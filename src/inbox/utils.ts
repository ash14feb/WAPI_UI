import type { Conversation } from "../api/types";

const LAST_SEEN_PREFIX = "wa.lastSeen.";

function getLastSeen(id: string): number {
  return Number(localStorage.getItem(LAST_SEEN_PREFIX + id) ?? 0);
}

export function isUnread(c: Conversation): boolean {
  if (c.unreadCount > 0) return true;
  if (!c.lastMessage || c.lastMessage.direction !== "INBOUND" || !c.lastMessageAt) return false;
  return new Date(c.lastMessageAt).getTime() > getLastSeen(c.id);
}

export function markSeen(id: string): void {
  localStorage.setItem(LAST_SEEN_PREFIX + id, String(Date.now()));
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) return "now";
  const secs = Math.floor(diff / 1000);
  if (secs < 60) return secs <= 5 ? "now" : `${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}
