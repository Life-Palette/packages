import {
  getMediaKind,
  getMediaLocation,
  type ImageMarker,
  type MediaDraft,
  type MediaLocation,
} from "./types";

export type UploadMediaBatch = (
  files: File[],
  locations: ReadonlyMap<File, MediaLocation>,
  privacy: ReadonlyMap<File, boolean>
) => Promise<ReadonlyArray<{ uid: string }>>;

/** Upload in draft order and bind markers to persistent file IDs, not indices. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Keep file ordering, privacy flags and returned IDs in one validation pass.
export async function uploadMediaDraft(
  draft: MediaDraft,
  upload: UploadMediaBatch
) {
  const files: File[] = [];
  const locations = new Map<File, MediaLocation>();
  const privacy = new Map<File, boolean>();
  const offsets = new Map<string, number>();
  for (const item of draft.items) {
    if (item.type !== "new") {
      continue;
    }
    offsets.set(item.id, files.length);
    files.push(item.data.file);
    const location = getMediaLocation(item.data);
    if (location) {
      locations.set(item.data.file, location);
    }
    if (item.data.videoFile) {
      files.push(item.data.videoFile);
    }
    if (typeof item.data.isPrivate === "boolean") {
      privacy.set(item.data.file, item.data.isPrivate);
      if (item.data.videoFile) {
        privacy.set(item.data.videoFile, item.data.isPrivate);
      }
    }
  }
  const uploaded = files.length ? await upload(files, locations, privacy) : [];
  const fileSecUids: string[] = [];
  const imageMarkers: Record<string, ImageMarker[]> = Object.create(null);
  for (const item of draft.items) {
    const offset = offsets.get(item.id);
    const uid =
      item.type === "existing"
        ? item.data.sec_uid
        : offset === undefined
          ? undefined
          : uploaded[offset]?.uid;
    if (!uid) {
      throw new Error("媒体文件未上传成功");
    }
    fileSecUids.push(uid);
    const points = draft.markers[item.id];
    const type =
      item.type === "existing" ? item.data.type : item.data.file.type;
    if (points?.length && getMediaKind(type) === "image") {
      imageMarkers[uid] = points.map((point) => ({
        ...point,
        label: point.label.trim(),
      }));
    }
  }
  return { fileSecUids, imageMarkers };
}
