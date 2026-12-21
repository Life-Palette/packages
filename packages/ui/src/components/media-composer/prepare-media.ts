import { createImageThumbnail } from "./create-image-thumbnail";

interface MediaPreparationOptions {
  compress?: boolean;
  maxSizeMB?: number;
  onProgress?: (progress: {
    percent: number;
    stage: "compress" | "md5" | "analyze";
  }) => void;
  thumbnail?: boolean;
}

export interface PreparedMediaUpload {
  compress: boolean;
  file: File;
  maxSizeMB?: number;
  metadata: Awaited<
    ReturnType<typeof import("@life-palette/media").analyzeMedia>
  >;
  source: File;
  thumbnail?: Blob;
}

export async function prepareMediaUpload(
  file: File,
  options: MediaPreparationOptions = {}
): Promise<PreparedMediaUpload> {
  const { analyzeMedia } = await import("@life-palette/media");
  const compressImage = options.compress
    ? (await import("@life-palette/uploader/web")).compressImage
    : undefined;
  const compressionWeight = options.compress ? 10 : 0;
  if (options.compress) {
    options.onProgress?.({ percent: 0, stage: "compress" });
  }
  const processed = compressImage
    ? await compressImage(file, {
        maxSizeMB: options.maxSizeMB,
        onProgress: (percent: number) =>
          options.onProgress?.({
            percent: Math.round(percent * 0.1),
            stage: "compress",
          }),
      })
    : file;
  if (options.compress) {
    options.onProgress?.({ percent: compressionWeight, stage: "compress" });
  }
  const metadata = await analyzeMedia(processed, {
    colorCount: 5,
    includeRawExif: true,
    onProgress: ({ percent, stage }) => {
      options.onProgress?.({
        percent: Math.round(
          compressionWeight +
            (stage === "md5"
              ? percent * 0.1
              : 10 + percent * ((20 - compressionWeight) / 100))
        ),
        stage: stage === "md5" ? "md5" : "analyze",
      });
    },
  });
  const thumbnail =
    options.thumbnail && metadata.image
      ? await createImageThumbnail(
          processed,
          metadata.basic.width,
          metadata.basic.height
        )
      : undefined;
  return {
    file: processed,
    metadata,
    source: file,
    ...(thumbnail ? { thumbnail } : {}),
    compress: !!options.compress,
    maxSizeMB: options.maxSizeMB,
  };
}
