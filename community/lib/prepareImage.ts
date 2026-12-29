export type CropArea = {
  /** Crop window in source pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
};

function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image"));
    };
    image.src = url;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Crop, shrink the longest edge, and re-encode before upload.
 * WebP keeps the photo sharp at a smaller size. The server still resizes again.
 */
async function encodeCrop(
  file: File,
  crop: CropArea,
  options: { maxEdge: number; quality: number; minEdge: number },
): Promise<Blob> {
  const image = await loadImage(file);
  const sourceWidth = Math.max(1, Math.round(crop.width));
  const sourceHeight = Math.max(1, Math.round(crop.height));
  const scale = Math.min(1, options.maxEdge / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  if (width < options.minEdge || height < options.minEdge) {
    throw new Error(`Crop is ${width} × ${height} px — too small. Keep at least ${options.minEdge} × ${options.minEdge} px.`);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the image");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);

  const quality = Math.min(0.95, Math.max(0.5, options.quality));
  const webp = await canvasBlob(canvas, "image/webp", quality);
  const blob = webp && webp.size > 0 ? webp : await canvasBlob(canvas, "image/jpeg", quality);
  if (!blob) throw new Error("Could not prepare the image");
  return blob;
}

/** Byte size of the photo that Use photo would upload at this quality. */
export async function estimatePreparedSize(
  file: File,
  crop: CropArea,
  options: { maxEdge: number; quality: number; minEdge: number },
): Promise<number> {
  const blob = await encodeCrop(file, crop, options);
  return blob.size;
}

export async function prepareImage(
  file: File,
  crop: CropArea,
  options: { maxEdge: number; quality: number; maxBytes: number; minEdge: number },
): Promise<File> {
  const blob = await encodeCrop(file, crop, options);
  if (blob.size > options.maxBytes) {
    throw new Error(`Prepared photo is still over ${options.maxBytes / (1024 * 1024)} MB. Lower the quality and try again.`);
  }
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  return new File([blob], `photo.${ext}`, { type: blob.type, lastModified: Date.now() });
}
