export const COMMUNITY_IMAGE_PRESET = {
  minEdge: 200,
  maxBytes: 2 * 1024 * 1024,
  /** Longest edge sent to the server. The server still resizes to fit 1600×1600. */
  maxEdge: 1600,
  accept: "image/jpeg,image/png,image/webp,image/gif",
  hint: "JPEG, PNG, WebP, or GIF · max 2 MB · at least 200×200 · crop and quality before upload · always resized on the server",
};

export const COMMUNITY_VIDEO_PRESET = {
  maxBytes: 20 * 1024 * 1024,
  accept: "video/mp4,video/webm",
  hint: "MP4 or WebM · max 20 MB",
};

export const AVATAR_PRESET = {
  maxBytes: 5 * 1024 * 1024,
  /** Square crop. 800 px stays sharp, and the server still resizes to 400×400. */
  maxEdge: 800,
  aspect: 1,
  accept: COMMUNITY_IMAGE_PRESET.accept,
  hint: "JPEG, PNG, WebP, or GIF · max 5 MB · at least 200×200 · square crop · always resized on the server",
};

export async function checkCommunityImage(file: File, maxBytes = COMMUNITY_IMAGE_PRESET.maxBytes): Promise<string | null> {
  if (file.size > maxBytes) {
    return `Each photo must be ${maxBytes / (1024 * 1024)} MB or smaller`;
  }
  if (!COMMUNITY_IMAGE_PRESET.accept.split(",").includes(file.type)) {
    return "Only JPEG, PNG, WebP, or GIF images are allowed";
  }
  const url = URL.createObjectURL(file);
  try {
    const size = await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error("Could not read image"));
      img.src = url;
    });
    if (size.width < 200 || size.height < 200) {
      return `Image is ${size.width} × ${size.height} px — too small. Use at least 200 × 200 px.`;
    }
    return null;
  } catch {
    return "Could not read the image size";
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function checkCommunityVideo(file: File): string | null {
  if (file.size > COMMUNITY_VIDEO_PRESET.maxBytes) return "Video must be 20 MB or smaller";
  if (!["video/mp4", "video/webm"].includes(file.type)) return "Only MP4 or WebM videos are allowed";
  return null;
}
