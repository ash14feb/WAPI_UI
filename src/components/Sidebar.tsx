import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { useUnreadCounts } from "../inbox/useUnreadCounts";
import type { UnreadCounts } from "../api/types";
import logoUrl from "../../public/unifylead-logo.png";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  MessageSquare,
  FileText,
  SendHorizontal,
  Users,
  Bot,
  Sparkles,
  Settings,
  LogOut,
  ShieldCheck,
  X,
  Plug,
  Star,
  Images,
  ClipboardList,
  MessageCircle,
  QrCode,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  Gauge,
} from "lucide-react";

interface NavChild {
  to: string;
  label: string;
  icon: LucideIcon;
}

interface NavLinkItem {
  to: string;
  label: string;
  icon: LucideIcon;
  children?: NavChild[];
}

const SECTIONS: Array<{ caption: string; links: NavLinkItem[] }> = [
  {
    caption: "Workspace",
    links: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/inbox", label: "Live Inbox", icon: MessageSquare },
      { to: "/instagram", label: "Instagram Inbox", icon: MessageCircle },
      { to: "/comments", label: "Instagram Comments", icon: MessageSquare },
      { to: "/facebook", label: "Facebook Inbox", icon: MessageCircle },
      { to: "/facebook/comments", label: "Facebook Comments", icon: MessageSquare },
    ],
  },
  {
    caption: "Engage",
    links: [
      { to: "/templates", label: "Templates", icon: FileText },
      { to: "/ai-template", label: "AI Templates", icon: Sparkles },
      { to: "/campaigns", label: "Campaigns", icon: SendHorizontal },
      { to: "/contacts", label: "Contacts", icon: Users },
      {
        to: "/google-business",
        label: "Google Business",
        icon: Star,
        children: [
          { to: "/reviews", label: "Reviews", icon: Star },
          { to: "/photos", label: "Photos", icon: Images },
        ],
      },
      { to: "/bots", label: "Chatbot", icon: Bot },
      { to: "/ai", label: "AI Agent", icon: Sparkles },
      { to: "/flows", label: "Flows", icon: ClipboardList },
      { to: "/store-invite-qr", label: "Store Invite QR", icon: QrCode },
    ],
  },
  {
    caption: "System",
    links: [
      { to: "/metrics", label: "Metrics", icon: Gauge },
      { to: "/integrations", label: "Integrations", icon: Plug },
      { to: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

const GOOGLE_GROUP_KEY = "unilead.googleBusinessOpen";

function badgeFor(to: string, unread: UnreadCounts | null): number | null {
  if (!unread) return null;
  if (to === "/inbox") return unread.total > 0 ? unread.total : null;
  if (to === "/comments") return unread.instagramComments > 0 ? unread.instagramComments : null;
  if (to === "/facebook/comments") return unread.facebookComments > 0 ? unread.facebookComments : null;
  return null;
}

function Badge({ count, label }: { count: number; label: string }) {
  return (
    <span className="side-badge" title={`${count} unread ${label}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

interface SidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({ mobileOpen = false, onClose, collapsed = false, onToggleCollapse }: SidebarProps) {
  const { user, tenant, logout } = useAuth();
  const navigate = useNavigate();
  const unread = useUnreadCounts();
  const [googleOpen, setGoogleOpen] = useState(() => localStorage.getItem(GOOGLE_GROUP_KEY) !== "0");

  function toggleGoogleGroup() {
    setGoogleOpen((open) => {
      localStorage.setItem(GOOGLE_GROUP_KEY, open ? "0" : "1");
      return !open;
    });
  }

  function handleLogout() {
    onClose?.();
    logout();
    navigate("/login", { replace: true });
  }

  const initial = user?.name ? user.name.charAt(0).toUpperCase() : "U";

  return (
    <nav className={`app-sidebar${mobileOpen ? " mobile-open" : ""}${collapsed ? " is-collapsed" : ""}`} aria-label="Main Navigation">
      <div className="brand">
        <div className="brand-logo-container">
          <img
            src={logoUrl}
            alt="UnifyLead"
            className="brand-logo"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
          <div className="brand-badge" title="Meta Cloud API Connected" />
        </div>
        <div className="brand-text">
          <span className="brand-name">
            UnifyLead
            <ShieldCheck size={16} color="var(--brand-teal)" />
          </span>
          <span className="brand-tagline">Enterprise WhatsApp SaaS</span>
        </div>

        {onClose && (
          <button
            type="button"
            className="mobile-sidebar-close"
            onClick={onClose}
            aria-label="Close menu"
            title="Close menu"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <ul className="side-nav">
        {SECTIONS.map((section) => (
          <li key={section.caption} className="side-section">
            <span className="side-caption" aria-hidden="true">{section.caption}</span>
            <ul className="side-section-links">
              {section.links.map((l) => {
                const Icon = l.icon;
                if (l.children) {
                  return (
                    <li key={l.to}>
                      <button
                        type="button"
                        className={`side-link side-group-toggle${googleOpen ? " open" : ""}`}
                        onClick={toggleGoogleGroup}
                        title={collapsed ? l.label : undefined}
                        aria-expanded={googleOpen}
                      >
                        <span className="side-icon">
                          <Icon size={18} />
                        </span>
                        <span className="side-label">{l.label}</span>
                        <ChevronDown size={14} className="side-chevron" />
                      </button>
                      {googleOpen && !collapsed && (
                        <ul className="side-subnav">
                          {l.children.map((child) => {
                            const ChildIcon = child.icon;
                            return (
                              <li key={child.to}>
                                <NavLink
                                  to={child.to}
                                  className={({ isActive }) => `side-link side-sub-link${isActive ? " active" : ""}`}
                                  onClick={() => onClose?.()}
                                >
                                  <span className="side-icon">
                                    <ChildIcon size={16} />
                                  </span>
                                  <span className="side-label">{child.label}</span>
                                </NavLink>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                }
                const badge = badgeFor(l.to, unread);
                return (
                  <li key={l.to}>
                    <NavLink
                      to={l.to}
                      end={l.to === "/facebook"}
                      title={collapsed ? l.label : undefined}
                      className={({ isActive }) => `side-link${isActive ? " active" : ""}`}
                      onClick={() => onClose?.()}
                    >
                      <span className="side-icon">
                        <Icon size={18} />
                      </span>
                      <span className="side-label">{l.label}</span>
                      {badge !== null && <Badge count={badge} label={l.label} />}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>

      <div className="side-footer">
        <div className="side-workspace" title={collapsed ? `${tenant?.name ?? "Enterprise Workspace"} · ${user?.email ?? ""}` : undefined}>
          <div className="side-avatar">{initial}</div>
          <div className="side-workspace-info">
            <span className="side-workspace-name">{tenant?.name ?? "Enterprise Workspace"}</span>
            <span className="muted tiny ellipsis">{user?.email ?? "active-user"}</span>
          </div>
        </div>

        <button className="side-signout" onClick={handleLogout} title={collapsed ? "Sign Out" : "Sign Out"}>
          <LogOut size={15} />
          <span className="side-label">Sign out</span>
        </button>

        {onToggleCollapse && (
          <button
            type="button"
            className="side-collapse-btn"
            onClick={onToggleCollapse}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
            <span className="side-label">Collapse</span>
          </button>
        )}
      </div>
    </nav>
  );
}
