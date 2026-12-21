const TARGET_TILE_EDGE = 192;
const MAX_THUMBNAIL_EDGE = 512;

/**
 * Generate the tile from the already prepared image, not its original bytes.
 * Size the short edge for square cover while bounding very wide/tall images.
 * The upload still uses the original prepared bytes and metadata.
 */
export async function createImageThumbnail(
  file: File,
  width: number | undefined,
  height: number | undefined
): Promise<Blob | undefined> {
  if (
    typeof document === "undefined" ||
    typeof createImageBitmap !== "function" ||
    !width ||
    !height ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 0 ||
    height < 0
  ) {
    return;
  }
  const scale = Math.min(
    1,
    TARGET_TILE_EDGE / Math.min(width, height),
    MAX_THUMBNAIL_EDGE / Math.max(width, height)
  );
  if (scale === 1) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
      resizeHeight: Math.max(1, Math.round(height * scale)),
      resizeQuality: "high",
      resizeWidth: Math.max(1, Math.round(width * scale)),
    });
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }
      context.drawImage(bitmap, 0, 0);
      return await new Promise<Blob | undefined>((resolve) =>
        canvas.toBlob((blob) => resolve(blob || undefined), "image/webp", 0.82)
      );
    } finally {
      bitmap.close();
    }
  } catch {
    // Thumbnail encoding is optional and must never fail upload preparation.
    return undefined;
  }
}
