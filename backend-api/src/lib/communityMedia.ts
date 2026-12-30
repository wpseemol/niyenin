import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  detectAvatarImageType,
  sanitizeOriginalName,
} from "./avatarImage.js";
import { checkImageDimensions, optimizeImageWithin } from "./imageOptimize.js";
import {
  discardUploadSource,
  ensureLocalUploadDir,
  readUploadSource,
  saveMediaFile,
  StorageError,
} from "./storage/files.js";

/** Videos, and the temporary files of a running upload. */
export const COMMUNITY_MEDIA_DIR = path.resolve(process.cwd(), "uploads", "community");
export const COMMUNITY_MEDIA_RELATIVE = "community";
/** Finished post photos. */
export const COMMUNITY_IMAGE_DIR = path.resolve(process.cwd(), "uploads", "community-post-image");
export const COMMUNITY_IMAGE_RELATIVE = "community-post-image";

export const COMMUNITY_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const COMMUNITY_VIDEO_MAX_BYTES = 20 * 1024 * 1024;
/** Host camera recording saved when a live stage ends. */
export const COMMUNITY_LIVE_RECORDING_MAX_BYTES = 40 * 1024 * 1024;
export const COMMUNITY_IMAGE_MAX_FILES = 6;
const IMAGE_MIN_BYTES = 32;
const VIDEO_MIN_BYTES = 32;

ensureLocalUploadDir(COMMUNITY_MEDIA_DIR);
ensureLocalUploadDir(COMMUNITY_IMAGE_DIR);

/** `niyenin-gadgets-basilisk-v3-pro-post-12`. Built from our own slugs, never the uploaded file name. */
export function communityImageBaseName(input: {
  shopSlug?: string | null;
  productSlug?: string | null;
  postId: bigint;
}) {
  const clean = (value: string | null | undefined, fallback: string) =>
    (value ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 60)
      .replace(/^-+|-+$/g, "") || fallback;
  return `${clean(input.shopSlug, "member")}-${clean(input.productSlug, "look")}-post-${input.postId}`;
}

export type CommunityVideoType = {
  mime: "video/mp4" | "video/webm";
  ext: ".mp4" | ".webm";
};

export type FinalizedCommunityFile =
  | {
      ok: true;
      kind: "image" | "video";
      mime: string;
      ext: string;
      size: number;
      fileName: string;
      width?: number;
      height?: number;
    }
  | { ok: false; message: string; code: string };

function fail(message: string, code: string): FinalizedCommunityFile {
  return { ok: false, message, code };
}

/** MP4 (`ftyp`) or WebM/EBML. Rejects HTML/PHP polyglots. */
export function detectCommunityVideoType(buffer: Buffer): CommunityVideoType | null {
  if (buffer.length < VIDEO_MIN_BYTES) return null;
  const head = buffer.subarray(0, Math.min(64, buffer.length)).toString("utf8");
  if (
    /^\s*<\?php/i.test(head) ||
    /^\s*<!DOCTYPE\s+html/i.test(head) ||
    /^\s*<html[\s>]/i.test(head) ||
    /^\s*<svg[\s>]/i.test(head)
  ) {
    return null;
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    return { mime: "video/mp4", ext: ".mp4" };
  }
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { mime: "video/webm", ext: ".webm" };
  }
  return null;
}

export function originalNameLooksSafe(name: string | undefined): boolean {
  const value = name ?? "";
  if (value.length > 255) return false;
  if (/[<>]|<\?|javascript:|\.svg$|\.html?$|\.php$/i.test(value)) return false;
  const ext = path.extname(value).toLowerCase();
  if (!ext) return true;
  return [".jpg", ".jpeg", ".png", ".webp", ".gif", ".mp4", ".webm"].includes(ext);
}

export async function finalizeCommunityImage(
  source: Buffer | string,
  declaredMime: string | null | undefined,
  /** From `communityImageBaseName`. */
  baseName: string,
): Promise<FinalizedCommunityFile> {
  let buffer: Buffer;
  try {
    buffer = readUploadSource(source);
  } catch {
    return fail("Failed to read uploaded image", "COMMUNITY_IMAGE_READ_FAILED");
  }

  const reject = (message: string, code: string): FinalizedCommunityFile => {
    discardUploadSource(source);
    return fail(message, code);
  };

  if (buffer.length < IMAGE_MIN_BYTES) {
    return reject("Image file is empty or too small", "COMMUNITY_IMAGE_TOO_SMALL");
  }
  if (buffer.length > COMMUNITY_IMAGE_MAX_BYTES) {
    return reject("Each photo must be 2 MB or smaller", "COMMUNITY_IMAGE_TOO_LARGE");
  }

  const detected = detectAvatarImageType(buffer);
  if (!detected) {
    return reject("Only JPEG, PNG, WebP, or GIF images are allowed", "COMMUNITY_IMAGE_INVALID_TYPE");
  }
  if (declaredMime && declaredMime !== detected.mime && declaredMime.startsWith("image/")) {
    return reject("File content does not match the declared image type", "COMMUNITY_IMAGE_MIME_MISMATCH");
  }

  const dims = await checkImageDimensions(buffer, "communityPost");
  if (!dims.ok) {
    discardUploadSource(source);
    return dims;
  }
  if (dims.width < 200 || dims.height < 200) {
    return reject(
      `Image is ${dims.width} × ${dims.height} px — too small. Use at least 200 × 200 px.`,
      "IMAGE_TOO_SMALL",
    );
  }

  try {
    const optimized = await optimizeImageWithin(buffer, "communityPost", COMMUNITY_IMAGE_MAX_BYTES, [86, 76, 64]);
    if (!optimized) {
      return reject("Each photo must be 2 MB or smaller after resize", "COMMUNITY_IMAGE_TOO_LARGE");
    }
    // The random part keeps names unique when a post has several photos.
    const fileName = `${baseName}-${randomUUID().slice(0, 8)}${optimized.ext}`;
    await saveMediaFile({
      absoluteDir: COMMUNITY_IMAGE_DIR,
      relativeDir: COMMUNITY_IMAGE_RELATIVE,
      fileName,
      body: optimized.output,
      contentType: optimized.mime,
    });
    discardUploadSource(source);
    return {
      ok: true,
      kind: "image",
      mime: optimized.mime,
      ext: optimized.ext,
      size: optimized.output.length,
      fileName,
      width: dims.width,
      height: dims.height,
    };
  } catch (error) {
    discardUploadSource(source);
    return fail(
      error instanceof StorageError ? "Failed to store photo" : "Failed to process photo",
      error instanceof StorageError ? "COMMUNITY_IMAGE_STORE_FAILED" : "COMMUNITY_IMAGE_PROCESS_FAILED",
    );
  }
}

export async function finalizeCommunityVideo(
  source: Buffer | string,
  declaredMime?: string | null,
  maxBytes = COMMUNITY_VIDEO_MAX_BYTES,
): Promise<FinalizedCommunityFile> {
  let buffer: Buffer;
  try {
    buffer = readUploadSource(source);
  } catch {
    return fail("Failed to read uploaded video", "COMMUNITY_VIDEO_READ_FAILED");
  }

  const reject = (message: string, code: string): FinalizedCommunityFile => {
    discardUploadSource(source);
    return fail(message, code);
  };

  if (buffer.length < VIDEO_MIN_BYTES) {
    return reject("Video file is empty or too small", "COMMUNITY_VIDEO_TOO_SMALL");
  }
  if (buffer.length > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return reject(`Video must be ${mb} MB or smaller`, "COMMUNITY_VIDEO_TOO_LARGE");
  }

  const detected = detectCommunityVideoType(buffer);
  if (!detected) {
    return reject("Only MP4 or WebM videos are allowed", "COMMUNITY_VIDEO_INVALID_TYPE");
  }
  if (
    declaredMime &&
    declaredMime !== detected.mime &&
    (declaredMime === "video/mp4" || declaredMime === "video/webm")
  ) {
    return reject("File content does not match the declared video type", "COMMUNITY_VIDEO_MIME_MISMATCH");
  }

  try {
    const fileName = `${randomUUID()}${detected.ext}`;
    await saveMediaFile({
      absoluteDir: COMMUNITY_MEDIA_DIR,
      relativeDir: COMMUNITY_MEDIA_RELATIVE,
      fileName,
      body: buffer,
      contentType: detected.mime,
    });
    discardUploadSource(source);
    return {
      ok: true,
      kind: "video",
      mime: detected.mime,
      ext: detected.ext,
      size: buffer.length,
      fileName,
    };
  } catch {
    discardUploadSource(source);
    return fail("Failed to store video", "COMMUNITY_VIDEO_STORE_FAILED");
  }
}

export { sanitizeOriginalName };
