export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: { code: string; message: string; details?: unknown };
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
  tenant: Tenant;
}

export interface ContactLabel {
  id: string;
  name: string;
  color?: string;
}

export interface ContactGroup {
  id: string;
  name: string;
  kind?: string;
  contactCount?: number;
}

export interface Contact {
  id: string;
  phone: string;
  name: string | null;
  profileName: string | null;
  email?: string | null;
  tags?: string | null;
  source?: string | null;
  sourceTemplateName?: string | null;
  groups?: ContactGroup[];
  labels?: ContactLabel[];
  createdAt?: string;
}

export interface Message {
  id: string;
  conversationId: string;
  whatsappMessageId: string | null;
  direction: "INBOUND" | "OUTBOUND";
  messageType: string;
  textContent: string | null;
  status: string;
  messageTimestamp: string | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  status: string;
  lastMessageAt: string | null;
  contact: Contact;
  whatsappAccount?: { id: string; businessName: string | null; displayPhoneNumber: string | null } | null;
  lastMessage: Message | null;
  unreadCount: number;
}

export interface MessageTemplate {
  id: string;
  name: string;
  language: string;
  category: string | null;
  status: string;
  componentsJson: string | null;
  /** Creation payload for DRAFT rows (absent for submitted/synced templates). */
  draftJson?: string | null;
}

export interface CampaignCounts {
  PENDING: number;
  SENT: number;
  FAILED: number;
  CANCELLED: number;
  total: number;
}

export interface Campaign {
  id: string;
  name: string;
  status: string;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  template: { id: string; name: string; language: string } | null;
  counts: CampaignCounts;
}

export interface CampaignRecipient {
  id: string;
  status: string;
  errorMessage: string | null;
  contact: Contact;
  message: {
    id: string;
    status: string;
    whatsappMessageId: string | null;
    messageTimestamp: string | null;
    errorCode: string | null;
    errorMessage: string | null;
  } | null;
}

export interface CampaignDetail extends Campaign {
  template: MessageTemplate | null;
  parametersJson: string | null;
  recipients: CampaignRecipient[];
}

export interface WhatsappAccount {
  id: string;
  businessName: string | null;
  displayPhoneNumber: string | null;
  wabaId: string;
  phoneNumberId: string;
  status: string;
  createdAt: string;
}

export type ApiKeyEnvironment = "live" | "test";

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  environment: ApiKeyEnvironment;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreatedApiKey {
  apiKey: ApiKeyRecord;
  key: string;
}

export interface UnreadCounts {
  whatsapp: number;
  instagram: number;
  facebook: number;
  website: number;
  instagramComments: number;
  facebookComments: number;
  total: number;
}

export interface WebsiteChannelSummary {
  id: string;
  name: string;
  agentName: string | null;
  siteKey: string;
  allowedOrigins: string[];
  welcomeMessage: string | null;
  primaryColor: string;
  enabled: boolean;
  conversationCount: number;
  createdAt: string;
}

export interface WebsiteConversation {
  id: string;
  visitorId: string;
  pageUrl: string | null;
  lastMessageText: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  status: string;
  channel: { id: string; name: string; primaryColor: string };
}

export interface WebsiteMessage {
  id: string;
  conversationId?: string;
  direction: "INBOUND" | "OUTBOUND";
  messageType: string;
  textContent: string | null;
  status: string;
  createdAt: string;
}

export interface DashboardSummary {
  messagesToday: number;
  deliveredToday: number;
  openConversations: number;
  totalCampaigns: number;
  whatsapp: (WhatsappAccount & { connected: boolean }) | null;
  platforms?: {
    whatsapp: { messages: number; comments: number };
    instagram: { messages: number; comments: number };
    facebook: { messages: number; comments: number };
    googleReviews: number;
  };
  unread?: UnreadCounts;
  inviteContacts?: { total: number; today: number };
  reviewFeedback?: { count: number; averageRating: number | null };
  aiUsage?: {
    requests: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null;
}

export interface AiUsageLog {
  id: string;
  source: string;
  model: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  latencyMs: number | null;
  createdAt: string;
}

export interface AiUsageTotals {
  requests: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface AiUsagePage {
  items: AiUsageLog[];
  nextCursor: string | null;
  totals: AiUsageTotals;
}

export interface StoreInvite {
  id: string;
  name: string;
  slug: string;
  welcomeMessage: string | null;
  sendTemplate: boolean;
  templateName: string | null;
  templateLanguage: string | null;
  status: string;
  createdAt: string;
  publicUrl: string;
  qrDataUrl: string;
  contactCount: number;
}

export interface InviteContact {
  id: string;
  name: string;
  phoneNumber: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
  sentAt: string | null;
  invite: { id: string; name: string };
}

export interface ApiUsageLog {
  id: string;
  keyName: string;
  keyPrefix: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  ip: string | null;
  userAgent: string | null;
  recipientMasked: string | null;
  createdAt: string;
}

export interface ApiUsagePage {
  items: ApiUsageLog[];
  nextCursor: string | null;
}

export interface PublicStoreInvite {
  name: string;
  welcomeMessage: string | null;
  businessName: string;
}

export interface InstagramAccount {
  igUserId: string;
  username: string | null;
  name: string | null;
  profilePicUrl: string | null;
  status?: string;
  subscribed?: boolean;
}

export interface InstagramStatus {
  configured: boolean;
  connected: boolean;
  tokenExpiresAt: string | null;
  accounts: InstagramAccount[];
}

export interface InstagramConversation {
  id: string;
  igUserId: string;
  username: string | null;
  name: string | null;
  lastMessageText: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  status: string;
  account: {
    igUserId: string;
    username: string | null;
    name: string | null;
    profilePicUrl: string | null;
  };
}

export interface InstagramMessage {
  id: string;
  conversationId: string;
  igMessageId: string | null;
  direction: "INBOUND" | "OUTBOUND";
  messageType: string;
  textContent: string | null;
  status: string;
  messageTimestamp: string | null;
  createdAt: string;
}

export interface InstagramMedia {
  id: string;
  caption: string | null;
  mediaType: string | null;
  mediaProductType: string | null;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  permalink: string | null;
  fetchedAt: string;
}

export interface InstagramComment {
  id: string;
  igCommentId: string;
  mediaId: string | null;
  mediaProductType: string | null;
  parentId: string | null;
  fromIgUserId: string | null;
  fromUsername: string | null;
  text: string | null;
  status: string;
  commentedAt: string | null;
  createdAt: string;
  account: {
    igUserId: string;
    username: string | null;
    name: string | null;
    profilePicUrl: string | null;
  };
  media: InstagramMedia | null;
}

export interface FacebookPage {
  pageId: string;
  name: string | null;
  category: string | null;
  pictureUrl: string | null;
  status?: string;
  subscribed?: boolean;
}

export interface FacebookStatus {
  configured: boolean;
  connected: boolean;
  tokenExpiresAt: string | null;
  pages: FacebookPage[];
}

export interface FacebookConversation {
  id: string;
  psid: string;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  profilePicUrl: string | null;
  lastMessageText: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  status: string;
  page: {
    pageId: string;
    name: string | null;
    pictureUrl: string | null;
  };
}

export interface FacebookMessage {
  id: string;
  conversationId: string;
  fbMessageId: string | null;
  direction: "INBOUND" | "OUTBOUND";
  messageType: string;
  textContent: string | null;
  status: string;
  messageTimestamp: string | null;
  createdAt: string;
}

export interface FacebookPost {
  id: string;
  message: string | null;
  permalinkUrl: string | null;
  fullPicture: string | null;
  postType: string | null;
  fetchedAt: string;
}

export interface FacebookComment {
  id: string;
  fbCommentId: string;
  postId: string | null;
  parentId: string | null;
  fromId: string | null;
  fromName: string | null;
  text: string | null;
  status: string;
  commentedAt: string | null;
  createdAt: string;
  page: {
    pageId: string;
    name: string | null;
    pictureUrl: string | null;
  };
  post: FacebookPost | null;
}

export interface GoogleBusinessStatus {
  configured: boolean;
  connected: boolean;
  reauthRequired?: boolean;
  googleEmail: string | null;
  scopes: string[];
  locationCount: number;
  lastSyncedAt: string | null;
}

export interface GoogleBusinessLocation {
  id: string;
  accountName: string;
  locationName: string;
  title: string;
  addressJson: string | null;
  phone: string | null;
  websiteUri: string | null;
  placeId: string | null;
  mapsUri: string | null;
  status: string;
  lastSyncedAt: string | null;
}

export interface GoogleBusinessReview {
  id: string;
  locationName: string;
  reviewId: string;
  rating: number;
  comment: string | null;
  reviewerName: string | null;
  reviewerPhotoUrl: string | null;
  reviewCreateTime: string;
  reviewUpdateTime: string | null;
  replyComment: string | null;
  replyUpdatedAt: string | null;
  syncedAt: string;
}

export interface GoogleMediaItem {
  /** Full resource name: accounts/{a}/locations/{l}/media/{id} */
  name: string;
  mediaFormat?: string;
  locationAssociation?: { category?: string };
  googleUrl?: string;
  thumbnailUrl?: string;
  sourceUrl?: string;
  dimensions?: { widthPx?: number; heightPx?: number };
  createTime?: string;
}

export interface ReviewInvite {
  id: string;
  name: string;
  slug: string;
  googleReviewUrl: string;
  status: string;
  createdAt: string;
  publicUrl: string;
  qrDataUrl: string;
  feedbackCount: number;
  lowRatingCount: number;
}

export interface ReviewFeedback {
  id: string;
  rating: number;
  name: string | null;
  phoneNumber: string | null;
  comment: string | null;
  createdAt: string;
}

export interface PublicReview {
  name: string;
  businessName: string;
  googleReviewUrl: string;
}

export interface AiTemplateDraftButton {
  type: "QUICK_REPLY" | "URL";
  text: string;
  url?: string;
  example?: string;
}

export interface AiTemplateDraft {
  name: string;
  language: string;
  category: "MARKETING";
  headerText: string;
  bodyText: string;
  footerText: string;
  examples: string[];
  buttons: AiTemplateDraftButton[];
}

export interface AiTemplateDraftIssue {
  field: string;
  message: string;
}

export interface AiTemplateGenerationResult {
  draft: AiTemplateDraft;
  issues: AiTemplateDraftIssue[];
}

export type SocialPlatform = "INSTAGRAM" | "FACEBOOK";
export type SocialMediaKind = "IMAGE" | "VIDEO";
export type SocialMediaSource = "AI" | "UPLOAD" | "GALLERY";

export interface SocialTargets {
  instagram: {
    configured: boolean;
    connected: boolean;
    accounts: Array<{
      igUserId: string;
      username: string | null;
      name: string | null;
      profilePicUrl: string | null;
    }>;
  };
  facebook: {
    configured: boolean;
    connected: boolean;
    pages: Array<{
      pageId: string;
      name: string | null;
      pictureUrl: string | null;
    }>;
  };
}

export interface SocialMediaAuth {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
  folder: string;
  imageMaxBytes: number;
  videoMaxBytes: number;
}

export interface SocialMediaAsset {
  url: string;
  fileId?: string;
  kind: SocialMediaKind;
  mimeType?: string;
  size?: number;
  thumbnailUrl?: string;
}

export interface SocialAiDraft {
  caption: string;
  hashtags: string[];
  imageUrl: string | null;
  imagePrompt: string | null;
  imageReady: boolean;
  logoUsed?: boolean;
  model: string;
}

export interface SocialGalleryItem {
  url: string;
  thumbnailUrl: string;
  fileId: string;
  name: string;
  mimeType: string;
  size: number | null;
  createdAt: string | null;
  source: "AI" | "UPLOAD";
}

export interface SocialGalleryPage {
  items: SocialGalleryItem[];
  hasMore: boolean;
  nextSkip: number | null;
}

export interface SocialBrandLogo {
  url: string;
  fileId: string | null;
  name: string;
  createdAt: string | null;
}

export interface SocialBranding {
  logo: SocialBrandLogo | null;
}

export interface SocialPublishResult {
  platform: SocialPlatform;
  targetId: string;
  targetName: string | null;
  status: "PUBLISHED" | "FAILED" | "SCHEDULED";
  externalId?: string;
  permalinkUrl?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface SocialPublishResponse {
  batchId: string;
  scheduledAt?: string;
  results: SocialPublishResult[];
}

export interface SocialPostRecord {
  id: string;
  platform: SocialPlatform;
  targetId: string;
  targetName: string | null;
  caption: string | null;
  linkUrl: string | null;
  mediaKind: SocialMediaKind | null;
  mediaUrl: string | null;
  mediaThumbUrl: string | null;
  mediaFileId: string | null;
  status: string;
  scheduledAt: string | null;
  externalId: string | null;
  permalinkUrl: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
