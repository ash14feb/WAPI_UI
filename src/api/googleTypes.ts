export interface GoogleWarning {
  section: string;
  code: string;
  message: string;
}

export type GoogleHealthStatus = "PASS" | "WARN" | "FAIL" | "UNKNOWN";

export interface GoogleHealthCheck {
  id: string;
  label: string;
  status: GoogleHealthStatus;
  weight: number;
  earned: number;
  detail: string;
  action?: { page: string; label: string };
}

export interface GoogleHealth {
  score: number;
  label: string;
  completeness: number;
  checks: GoogleHealthCheck[];
  computedAt: string;
}

export interface GoogleOverviewLocation {
  locationName: string;
  title: string;
  accountName: string;
  phone: string | null;
  websiteUri: string | null;
  address: Record<string, unknown> | null;
  mapsUri: string | null;
  placeId: string | null;
  lastSyncedAt: string | null;
}

export interface GoogleOverviewPerformanceMetric {
  metric: string;
  label: string;
  total: number;
  previousTotal: number | null;
  deltaPct: number | null;
  supported: boolean;
}

export interface GoogleReviewSummary {
  total: number;
  averageRating: number | null;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
  replied: number;
  unreplied: number;
  replyRate: number | null;
  averageResponseHours: number | null;
  repliedWithin24HoursRate: number | null;
  newReviews30d: number;
}

export interface GoogleOverview {
  connected: boolean;
  configured: boolean;
  reauthRequired: boolean;
  location: GoogleOverviewLocation | null;
  range: { start: string; end: string; days: number };
  health: GoogleHealth;
  performance: {
    impressionsTotal: number;
    previousImpressionsTotal: number | null;
    impressionsDeltaPct: number | null;
    sparkline: Array<{ date: string; value: number }>;
    metrics: GoogleOverviewPerformanceMetric[];
    stale: boolean;
    lastFetchedAt: string | null;
  } | null;
  engagement: {
    reviews: GoogleReviewSummary;
    newReviews30d: number;
    questions: { total: number; unanswered: number };
    posts: { total: number; last30d: number; latestAt: string | null };
  } | null;
  content: {
    photos: { count: number; capped: boolean; syncedAt: string } | null;
    posts: Array<{ name: string; summary: string | null; topicType: string; state: string; createTime: string | null }>;
    recentReviews: Array<{
      reviewId: string;
      rating: number;
      reviewerName: string | null;
      comment: string | null;
      reviewCreateTime: string;
      replyComment: string | null;
    }>;
  } | null;
  warnings: GoogleWarning[];
  syncedAt: string;
}

export interface GoogleHealthSummary {
  connected: boolean;
  configured: boolean;
  reauthRequired: boolean;
  location: { locationName: string; title: string } | null;
  health: GoogleHealth;
  syncedAt: string;
}

export interface GoogleSeriesPoint {
  date: string;
  value: number;
}

export interface GooglePerformanceMetric {
  metric: string;
  label: string;
  unit: "count";
  total: number;
  previousTotal: number | null;
  deltaPct: number | null;
  supported: boolean;
  series: GoogleSeriesPoint[];
  coverage: { days: number; fetchedDays: number; missingDays: number; lastFetchedAt: string | null };
}

export interface GooglePerformance {
  locationName: string;
  range: { start: string; end: string; days: number };
  previousRange: { start: string; end: string; days: number };
  metrics: GooglePerformanceMetric[];
  updatedAt: string | null;
  warnings: GoogleWarning[];
}

export interface GoogleKeywordEntry {
  keyword: string;
  impressions: number | null;
  isThreshold: boolean;
  monthly: Array<{ year: number; month: number; impressions: number | null; threshold: number | null }>;
}

export interface GoogleKeywords {
  locationName: string;
  months: Array<{ year: number; month: number }>;
  totalImpressions: number;
  keywords: GoogleKeywordEntry[];
  coverage: Array<{ year: number; month: number; fetchedAt: string }>;
  warnings: GoogleWarning[];
}

export interface GoogleTimePeriod {
  openDay?: string;
  openTime?: string | GoogleClockParts;
  closeDay?: string;
  closeTime?: string | GoogleClockParts;
}

export interface GoogleDateTimeParts {
  year?: number;
  month?: number;
  day?: number;
}

export interface GoogleClockParts {
  hours?: number;
  minutes?: number;
}

export interface GoogleSpecialHourPeriod {
  startDate?: GoogleDateTimeParts;
  startTime?: GoogleClockParts;
  endDate?: GoogleDateTimeParts;
  endTime?: GoogleClockParts;
  closed?: boolean;
}

export interface GoogleAttributeMetadata {
  attributeId?: string;
  displayName?: string;
  groupDisplayName?: string;
  valueType?: string;
  isRepeatable?: boolean;
  valueMetadata?: Array<{ value?: string; displayName?: string }>;
  parent?: string;
}

export interface GoogleAttributeValue {
  name?: string;
  valueType?: string;
  values?: Array<string | boolean>;
  repeatedEnumValue?: { setValues?: string[] };
}

export interface GoogleProfileCategory {
  name: string;
  displayName: string | null;
}

export interface GoogleProfileLocation {
  locationName: string;
  locationId: string;
  accountName: string;
  title: string;
  description: string | null;
  phone: string | null;
  websiteUri: string | null;
  categories: { primaryCategory: GoogleProfileCategory | null; additionalCategories: GoogleProfileCategory[] };
  regularHours: { periods: GoogleTimePeriod[] };
  specialHours: { specialHourPeriods: GoogleSpecialHourPeriod[] };
  openInfo: { status: string; canReopen: boolean | null };
  storefrontAddress: Record<string, unknown> | null;
  metadata: { placeId: string | null; mapsUri: string | null };
}

export interface GoogleProfile {
  location: GoogleProfileLocation;
  attributes: { metadata: GoogleAttributeMetadata[]; values: GoogleAttributeValue[] };
  syncedAt: string | null;
  warnings: GoogleWarning[];
}

export interface GoogleProfileUpdateInput {
  description?: string;
  primaryPhone?: string;
  websiteUri?: string;
  primaryCategory?: string;
  additionalCategories?: string[];
  regularHours?: { periods: GoogleTimePeriod[] };
  specialHours?: {
    specialHourPeriods: Array<{
      startDate: string;
      endDate?: string;
      startTime?: string;
      endTime?: string;
      closed?: boolean;
    }>;
  };
  openStatus?: "OPEN" | "CLOSED_TEMPORARILY" | "CLOSED_PERMANENTLY";
}

export interface GoogleCategoryOption {
  name: string;
  displayName: string | null;
}

export interface GoogleLocalPostEventDto {
  title?: string;
  schedule?: {
    startDate?: GoogleDateTimeParts;
    startTime?: GoogleClockParts;
    endDate?: GoogleDateTimeParts;
    endTime?: GoogleClockParts;
  };
}

export interface GoogleLocalPostDto {
  name: string;
  postId: string;
  topicType: string;
  summary: string | null;
  state: string;
  callToAction: { actionType?: string; url?: string } | null;
  media: Array<{ mediaFormat?: string; sourceUrl?: string }> | null;
  event: GoogleLocalPostEventDto | null;
  offer: { couponCode?: string; redeemOnlineUrl?: string; termsConditions?: string } | null;
  scheduledTime: string | null;
  googlePostUrl: string | null;
  createTime: string | null;
  updateTime: string | null;
}

export interface GoogleQuestionAnswer {
  authorName: string | null;
  authorType: string | null;
  text: string | null;
  updateTime: string | null;
}

export interface GoogleQuestionDto {
  name: string;
  questionId: string;
  authorName: string | null;
  text: string | null;
  createTime: string | null;
  updateTime: string | null;
  answerCount: number;
  merchantAnswer: { text: string; updatedAt: string | null } | null;
  answers: GoogleQuestionAnswer[];
}

export interface GoogleSyncCycleResult {
  tenants: number;
  locations: number;
  warnings: GoogleWarning[];
}
