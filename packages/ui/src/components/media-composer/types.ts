export type MediaPreparationStatus = "queued" | "processing" | "settled";

import type { ReactNode } from "react";

export interface MediaLocation {
  lat: number;
  lng: number;
}
export interface ImageMarker {
  description?: string;
  id: string;
  label: string;
  x: number;
  y: number;
}
export interface PreparedMedia {
  file: File;
  isPrivate?: boolean;
  videoFile?: File;
}
export interface ExistingMedia {
  blurhash?: string;
  isPrivate?: boolean;
  name: string;
  sec_uid: string;
  thumbnailUrl?: string;
  type: string;
  url: string;
}
export type ComposerMediaItem =
  | { id: string; type: "new"; data: PreparedMedia & Partial<MediaLocation> }
  | {
      id: string;
      type: "existing";
      data: ExistingMedia & Partial<MediaLocation>;
    };

export interface MediaDraft {
  items: ComposerMediaItem[];
  markers: Record<string, ImageMarker[]>;
}
export type RenderLocationPicker = (options: {
  initialLocation?: MediaLocation;
  onClose: () => void;
  onLocationSelect: (location: MediaLocation) => void;
}) => ReactNode;

export function getMediaLocation(
  data: Partial<MediaLocation>
): MediaLocation | undefined {
  const { lat, lng } = data;
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return;
  }
  return { lat, lng };
}

export function getMediaKind(type: string): "image" | "video" | "file" {
  const mime = type.toLowerCase();
  if (mime.startsWith("image/")) {
    return "image";
  }
  if (mime.startsWith("video/")) {
    return "video";
  }
  return "file";
}

export function acceptsFile(file: File, accept?: string): boolean {
  const types = accept
    ?.toLowerCase()
    .split(",")
    .map((type) => type.trim())
    .filter(Boolean);
  if (!types?.length) {
    return true;
  }
  const mime = file.type.toLowerCase();
  return types.some((type) => {
    if (type.startsWith(".")) {
      return file.name.toLowerCase().endsWith(type);
    }
    if (type.endsWith("/*")) {
      return mime.startsWith(type.slice(0, -1));
    }
    return mime === type;
  });
}
