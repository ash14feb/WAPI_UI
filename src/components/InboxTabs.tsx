import { Link, useSearchParams } from "react-router-dom";
import {
  FacebookIcon,
  InstagramIcon,
  WhatsAppIcon,
} from "./BrandIcons";
import { Globe, LayoutGrid } from "lucide-react";
import { useUnreadCounts } from "../inbox/useUnreadCounts";

export type InboxPlatform =
  | "whatsapp"
  | "instagram"
  | "facebook"
  | "website"
  | "instagram-comments"
  | "facebook-comments"
  | "all";

const PLATFORM_IDS: InboxPlatform[] = [
  "whatsapp",
  "instagram",
  "facebook",
  "website",
  "instagram-comments",
  "facebook-comments",
  "all",
];

export function useInboxPlatform(): InboxPlatform {
  const [params] = useSearchParams();
  const raw = params.get("platform") as InboxPlatform | null;
  return raw && PLATFORM_IDS.includes(raw) ? raw : "whatsapp";
}

function TabIcon({ platform }: { platform: InboxPlatform }) {
  switch (platform) {
    case "whatsapp":
      return <WhatsAppIcon size={16} />;
    case "instagram":
    case "instagram-comments":
      return <InstagramIcon size={16} />;
    case "facebook":
    case "facebook-comments":
      return <FacebookIcon size={16} />;
    case "website":
      return <Globe size={16} />;
    default:
      return <LayoutGrid size={16} />;
  }
}

const TABS: Array<{ id: InboxPlatform; label: string; href: string }> = [
  { id: "whatsapp", label: "WhatsApp", href: "/inbox" },
  { id: "instagram", label: "Instagram", href: "/inbox?platform=instagram" },
  { id: "facebook", label: "Facebook", href: "/inbox?platform=facebook" },
  { id: "website", label: "Website", href: "/inbox?platform=website" },
  { id: "instagram-comments", label: "Instagram Comments", href: "/inbox?platform=instagram-comments" },
  { id: "facebook-comments", label: "Facebook Comments", href: "/inbox?platform=facebook-comments" },
  { id: "all", label: "ALL", href: "/inbox?platform=all" },
];

export function InboxTabs() {
  const active = useInboxPlatform();
  const unread = useUnreadCounts();

  const badgeFor = (id: InboxPlatform): number | null => {
    if (!unread) return null;
    if (id === "instagram-comments") return unread.instagramComments > 0 ? unread.instagramComments : null;
    if (id === "facebook-comments") return unread.facebookComments > 0 ? unread.facebookComments : null;
    if (id === "website") return unread.website > 0 ? unread.website : null;
    return null;
  };

  return (
    <div className="inbox-tabs" role="tablist" aria-label="Inbox platforms">
      {TABS.map((tab) => {
        const badge = badgeFor(tab.id);
        return (
          <Link
            key={tab.id}
            to={tab.href}
            role="tab"
            aria-selected={active === tab.id}
            className={`inbox-tab tab-${tab.id}${active === tab.id ? " active" : ""}`}
          >
            <span className="inbox-tab-icon">
              <TabIcon platform={tab.id} />
            </span>
            <span className="inbox-tab-label">{tab.label}</span>
            {badge !== null && (
              <span className="inbox-tab-badge">{badge > 99 ? "99+" : badge}</span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
