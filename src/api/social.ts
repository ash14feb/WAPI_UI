import { api, ApiError } from "./client";
import type {
  SocialAiDraft,
  SocialMediaAsset,
  SocialMediaAuth,
  SocialMediaKind,
  SocialPlatform,
  SocialPostRecord,
  SocialPublishResponse,
  SocialTargets,
} from "./types";

const IMAGEKIT_UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";
/** Caption + OpenAI image generation + ImageKit upload can exceed the default 20s API timeout. */
const AI_DRAFT_TIMEOUT_MS = 90_000;

export function getSocialTargets(): Promise<SocialTargets> {
  return api<SocialTargets>("/api/v1/social/targets");
}

export function getSocialMediaAuth(): Promise<SocialMediaAuth> {
  return api<SocialMediaAuth>("/api/v1/social/media/auth");
}

export interface CreateSocialPostInput {
  caption?: string;
  linkUrl?: string;
  media?: SocialMediaAsset;
  targets: Array<{ platform: SocialPlatform; targetId: string }>;
}

export function createSocialPost(input: CreateSocialPostInput): Promise<SocialPublishResponse> {
  return api<SocialPublishResponse>("/api/v1/social/posts", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listSocialPosts(limit = 50): Promise<{ items: SocialPostRecord[] }> {
  return api<{ items: SocialPostRecord[] }>(`/api/v1/social/posts?limit=${limit}`);
}

export function generateSocialPostDraft(
  prompt: string,
  generateImage: boolean,
): Promise<SocialAiDraft> {
  return api<SocialAiDraft>(
    "/api/v1/ai/social-post",
    {
      method: "POST",
      body: JSON.stringify({ prompt, generateImage }),
    },
    false,
    AI_DRAFT_TIMEOUT_MS,
  );
}

function imagekitErrorMessage(json: unknown, fallback: string): string {
  if (json && typeof json === "object") {
    const obj = json as { message?: unknown; error?: { message?: unknown } };
    if (typeof obj.error?.message === "string") return obj.error.message;
    if (typeof obj.message === "string") return obj.message;
  }
  return fallback;
}

/** Browser-direct upload; the API only signs the request, so large videos bypass Vercel limits. */
export async function uploadSocialMedia(
  file: File,
  auth: SocialMediaAuth,
  kind: SocialMediaKind,
): Promise<SocialMediaAsset> {
  const limit = kind === "IMAGE" ? auth.imageMaxBytes : auth.videoMaxBytes;
  if (file.size > limit) {
    throw new ApiError(
      "MEDIA_TOO_LARGE",
      `File is ${(file.size / (1024 * 1024)).toFixed(1)} MB — the limit is ${(limit / (1024 * 1024)).toFixed(0)} MB`,
      400,
    );
  }

  const form = new FormData();
  form.append("file", file);
  form.append("fileName", `${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`);
  form.append("publicKey", auth.publicKey);
  form.append("token", auth.token);
  form.append("expire", String(auth.expire));
  form.append("signature", auth.signature);
  form.append("folder", auth.folder);
  form.append("useUniqueFileName", "true");

  let res: Response;
  try {
    res = await fetch(IMAGEKIT_UPLOAD_URL, { method: "POST", body: form });
  } catch (err) {
    throw new ApiError(
      "NETWORK_ERROR",
      err instanceof Error ? `ImageKit upload failed: ${err.message}` : "ImageKit upload failed",
      0,
    );
  }

  const json = (await res.json().catch(() => null)) as
    | {
        fileId?: string;
        url?: string;
        thumbnailUrl?: string;
        fileType?: string;
        size?: number;
        message?: string;
      }
    | null;
  if (!res.ok || !json?.url) {
    throw new ApiError(
      "IMAGEKIT_UPLOAD_FAILED",
      imagekitErrorMessage(json, `ImageKit upload failed (HTTP ${res.status})`),
      res.status,
    );
  }

  // ImageKit's fileType is a coarse "image"/"video" label, not a MIME type.
  return {
    url: json.url,
    fileId: json.fileId,
    kind,
    mimeType: file.type || (kind === "IMAGE" ? "image/jpeg" : "video/mp4"),
    size: json.size ?? file.size,
    thumbnailUrl: json.thumbnailUrl || undefined,
  };
}
