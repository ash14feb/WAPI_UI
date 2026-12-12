import { useId, type ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CircleCheck,
  CircleDashed,
  CircleHelp,
  Info,
  LayoutDashboard,
  MapPin,
  MessageSquareText,
  Send,
  Star,
  XCircle,
} from "lucide-react";
import type { GoogleHealthCheck, GoogleHealthStatus, GoogleWarning } from "../api/googleTypes";
import type { GoogleBusinessLocation } from "../api/types";

export const GOOGLE_TABS = [
  { to: "/google-business", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/google-business/performance", label: "Performance", icon: BarChart3 },
  { to: "/google-business/profile", label: "Profile", icon: MapPin },
  { to: "/google-business/posts", label: "Posts", icon: Send },
  { to: "/google-business/questions", label: "Q&A", icon: CircleHelp },
  { to: "/reviews", label: "Reviews", icon: Star },
  { to: "/photos", label: "Photos", icon: MessageSquareText },
];

export function GoogleNav() {
  return (
    <nav className="google-tabs" aria-label="Google Business sections">
      {GOOGLE_TABS.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `google-tab${isActive ? " active" : ""}`}
          >
            <Icon size={15} />
            {tab.label}
          </NavLink>
        );
      })}
    </nav>
  );
}

export function LocationSelect({
  locations,
  value,
  onChange,
  allowAll = false,
  label = "Location",
}: {
  locations: GoogleBusinessLocation[];
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
  label?: string;
}) {
  return (
    <label className="google-location-select">
      <span className="sr-only">{label}</span>
      <MapPin size={15} />
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
        {allowAll && <option value="">All locations</option>}
        {!allowAll && locations.length > 1 && <option value="">Choose a location…</option>}
        {locations.map((location) => (
          <option key={location.locationName} value={location.locationName}>
            {location.title}
          </option>
        ))}
      </select>
    </label>
  );
}

export function RangeTabs({
  value,
  onChange,
}: {
  value: "7d" | "30d" | "90d";
  onChange: (value: "7d" | "30d" | "90d") => void;
}) {
  return (
    <div className="seg-tabs" role="tablist" aria-label="Date range">
      {(["7d", "30d", "90d"] as const).map((range) => (
        <button
          key={range}
          type="button"
          role="tab"
          aria-selected={value === range}
          className={`seg-tab${value === range ? " active" : ""}`}
          onClick={() => onChange(range)}
        >
          {range === "7d" ? "7 days" : range === "30d" ? "30 days" : "90 days"}
        </button>
      ))}
    </div>
  );
}

const STATUS_META: Record<GoogleHealthStatus, { label: string; className: string }> = {
  PASS: { label: "Good", className: "is-good" },
  WARN: { label: "Improve", className: "is-warn" },
  FAIL: { label: "Missing", className: "is-bad" },
  UNKNOWN: { label: "No data", className: "is-unknown" },
};

const CHECKLIST_META = {
  PASS: { label: "Complete", Icon: CircleCheck, className: "is-good" },
  WARN: { label: "Needs attention", Icon: AlertCircle, className: "is-warn" },
  FAIL: { label: "Needs attention", Icon: XCircle, className: "is-bad" },
  UNKNOWN: { label: "Not tracked", Icon: CircleDashed, className: "is-unknown" },
} as const;

/** Google-style completion checklist: one row per profile item with a tick or warning. */
export function HealthChecklist({ checks }: { checks: GoogleHealthCheck[] }) {
  return (
    <ul className="health-checklist">
      {checks.map((check) => {
        const meta = CHECKLIST_META[check.status];
        const Icon = meta.Icon;
        const body = (
          <>
            <Icon size={18} className={`health-checklist-icon ${meta.className}`} aria-hidden />
            <span className="health-checklist-text">
              <strong>{check.label}</strong>
              <span>{check.detail}</span>
            </span>
            <span className={`health-checklist-status ${meta.className}`}>{meta.label}</span>
          </>
        );
        return (
          <li key={check.id}>
            {check.action && check.status !== "PASS" ? (
              <Link to={check.action.page} className="health-checklist-item">
                {body}
              </Link>
            ) : (
              <span className="health-checklist-item">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function HealthDot({ status }: { status: GoogleHealthStatus }) {
  const meta = STATUS_META[status];
  return <span className={`health-dot ${meta.className}`} title={meta.label} aria-label={meta.label} />;
}

export function HealthRing({ score, size = 116 }: { score: number; size?: number }) {
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const color = clamped >= 85 ? "var(--success)" : clamped >= 70 ? "var(--brand-teal)" : clamped >= 50 ? "var(--warning)" : "var(--danger)";
  return (
    <div className="health-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Health score ${clamped} of 100`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--bg-subtle)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="health-ring-value">
        <strong>{clamped}</strong>
        <span>/ 100</span>
      </div>
    </div>
  );
}

export function Sparkline({
  points,
  height = 52,
  color = "var(--brand-teal)",
  label,
}: {
  points: Array<{ date: string; value: number }>;
  height?: number;
  color?: string;
  label?: string;
}) {
  const gradientId = useId().replace(/:/g, "");
  const width = 240;
  if (points.length === 0) return <div className="sparkline-empty" style={{ height }}>No data yet</div>;
  const values = points.map((point) => point.value);
  const max = Math.max(...values, 1);
  const step = points.length > 1 ? width / (points.length - 1) : width;
  const coords = points.map((point, index) => {
    const x = points.length === 1 ? width / 2 : index * step;
    const y = height - 4 - (point.value / max) * (height - 8);
    return [x, y] as const;
  });
  const line = coords.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={label ?? "Trend"}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function DeltaBadge({ value }: { value: number | null }) {
  if (value === null || Number.isNaN(value)) return <span className="delta-badge is-flat">—</span>;
  const good = value > 0;
  const flat = value === 0;
  return (
    <span className={`delta-badge ${flat ? "is-flat" : good ? "is-up" : "is-down"}`}>
      {flat ? "0%" : `${good ? "▲" : "▼"} ${Math.abs(value)}%`}
    </span>
  );
}

export function ReviewStars({ rating }: { rating: number }) {
  return (
    <span className="review-stars" title={`${rating} of 5`} aria-label={`${rating} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <span key={value} style={{ opacity: value <= rating ? 1 : 0.22 }}>★</span>
      ))}
    </span>
  );
}

export function WarningList({ warnings }: { warnings: GoogleWarning[] }) {
  if (warnings.length === 0) return null;
  const unique = Array.from(new Map(warnings.map((warning) => [`${warning.section}:${warning.code}`, warning])).values());
  return (
    <div className="google-warnings" role="status">
      <AlertTriangle size={16} />
      <div>
        <strong>Some sections could not refresh</strong>
        <ul>
          {unique.slice(0, 4).map((warning) => (
            <li key={`${warning.section}:${warning.code}`}>{warning.message}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="google-info-note">
      <Info size={15} />
      <span>{children}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="google-empty">
      <div className="google-empty-icon">
        <MapPin size={22} />
      </div>
      <strong>{title}</strong>
      <p>{description}</p>
      {action}
    </div>
  );
}
