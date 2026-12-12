import { api } from "./client";
import type {
  GoogleCategoryOption,
  GoogleHealthSummary,
  GoogleKeywords,
  GoogleLocalPostDto,
  GoogleOverview,
  GooglePerformance,
  GoogleProfile,
  GoogleProfileUpdateInput,
  GoogleQuestionDto,
  GoogleReviewSummary,
  GoogleSyncCycleResult,
  GoogleWarning,
} from "./googleTypes";

const BASE = "/api/v1/integrations/google";

type Warning = GoogleWarning;

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function getHealth(locationName?: string): Promise<GoogleHealthSummary> {
  return api<GoogleHealthSummary>(`${BASE}/health${qs({ locationName })}`);
}

export function getOverview(params: { locationName?: string; range?: "7d" | "30d" | "90d" }): Promise<GoogleOverview> {
  return api<GoogleOverview>(`${BASE}/overview${qs(params)}`, {}, false, 45_000);
}

export function getPerformance(params: {
  locationName: string;
  range?: "7d" | "30d" | "90d";
  start?: string;
  end?: string;
  metrics?: string[];
  compare?: boolean;
}): Promise<GooglePerformance> {
  return api<GooglePerformance>(
    `${BASE}/performance${qs({
      locationName: params.locationName,
      range: params.range,
      start: params.start,
      end: params.end,
      metrics: params.metrics?.join(","),
      compare: params.compare,
    })}`,
    {},
    false,
    45_000,
  );
}

export function getKeywords(params: {
  locationName: string;
  months?: number;
  limit?: number;
}): Promise<GoogleKeywords> {
  return api<GoogleKeywords>(
    `${BASE}/keywords${qs({ locationName: params.locationName, months: params.months, limit: params.limit })}`,
    {},
    false,
    45_000,
  );
}

export function getProfile(locationName: string, refresh = false): Promise<GoogleProfile> {
  return api<GoogleProfile>(`${BASE}/profile${qs({ locationName, refresh })}`, {}, false, 45_000);
}

export function updateProfile(
  locationName: string,
  updates: GoogleProfileUpdateInput,
  validateOnly = false,
): Promise<{ location: GoogleProfile["location"]; appliedMask: string[]; pending: boolean; warnings: Warning[] }> {
  return api(`${BASE}/profile`, {
    method: "PATCH",
    body: JSON.stringify({ locationName, updates, validateOnly }),
  });
}

export function searchCategories(params: {
  regionCode?: string;
  locationName?: string;
  q?: string;
  pageToken?: string;
}): Promise<{ categories: GoogleCategoryOption[]; nextPageToken: string | null }> {
  return api(`${BASE}/categories${qs(params)}`);
}

export function updateAttributes(payload: {
  locationName: string;
  updates?: Array<{ attributeId: string; valueType?: string; values?: Array<string | boolean>; repeatedEnumValue?: string[] }>;
  remove?: string[];
  validateOnly?: boolean;
}): Promise<{ metadata: GoogleProfile["attributes"]["metadata"]; values: GoogleProfile["attributes"]["values"]; appliedMask: string[]; pending: boolean }> {
  return api(`${BASE}/attributes`, { method: "PUT", body: JSON.stringify(payload) }, false, 45_000);
}

export function listPosts(params: {
  locationName: string;
  state?: string;
  limit?: number;
  offset?: number;
}): Promise<{ posts: GoogleLocalPostDto[]; total: number; syncedAt: string | null; warnings: Warning[] }> {
  return api(`${BASE}/posts${qs(params)}`, {}, false, 45_000);
}

export function createPost(input: {
  locationName: string;
  topicType?: "STANDARD" | "EVENT" | "OFFER";
  summary: string;
  languageCode?: string;
  callToAction?: { actionType: string; url?: string };
  media?: { sourceUrl: string };
  event?: { title: string; startDate: string; startTime?: string; endDate: string; endTime?: string };
  offer?: { couponCode?: string; redeemOnlineUrl?: string; terms?: string };
  scheduledTime?: string;
}): Promise<{ post: GoogleLocalPostDto }> {
  return api(`${BASE}/posts`, { method: "POST", body: JSON.stringify(input) });
}

export function deletePost(locationName: string, name: string): Promise<{ deleted: boolean }> {
  return api(`${BASE}/posts${qs({ locationName, name })}`, { method: "DELETE" });
}

export function syncPosts(locationName?: string): Promise<{ locations: number; posts: number; warnings: Warning[] }> {
  return api(`${BASE}/posts/sync`, { method: "POST", body: JSON.stringify({ locationName }) }, false, 45_000);
}

export function syncQuestions(locationName?: string): Promise<{ locations: number; questions: number; warnings: Warning[] }> {
  return api(`${BASE}/questions/sync`, { method: "POST", body: JSON.stringify({ locationName }) }, false, 45_000);
}

export function listQuestions(params: {
  locationName: string;
  filter?: "all" | "unanswered";
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<{ questions: GoogleQuestionDto[]; total: number; unanswered: number; syncedAt: string | null; warnings: Warning[] }> {
  return api(`${BASE}/questions${qs(params)}`, {}, false, 45_000);
}

export function answerQuestion(
  locationName: string,
  questionName: string,
  text: string,
): Promise<{ question: GoogleQuestionDto }> {
  return api(`${BASE}/questions/answer`, { method: "POST", body: JSON.stringify({ locationName, questionName, text }) });
}

export function reviewsSummary(locationName?: string): Promise<GoogleReviewSummary> {
  return api(`${BASE}/reviews/summary${qs({ locationName })}`);
}

export function photoCount(locationName: string, refresh = false): Promise<{ count: number; capped: boolean; syncedAt: string; warnings: Warning[] }> {
  return api(`${BASE}/photos/count${qs({ locationName, refresh })}`, {}, false, 45_000);
}

export function syncAll(): Promise<GoogleSyncCycleResult> {
  return api(`${BASE}/sync/all`, { method: "POST", body: "{}" }, false, 120_000);
}
