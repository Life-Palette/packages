// biome-ignore-all lint/performance/noJsxPropsBind: Inline editor actions capture the current attachment ID and share one draft transaction.
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
} from "@dnd-kit/sortable";
import type {} from "@eosjs/ui/jsx-types";
import { FilePlus, ImagePlus, Plus } from "lucide-react";
import { Tooltip } from "radix-ui";
import {
  type Dispatch,
  type DragEvent,
  type SetStateAction,
  useRef,
  useState,
} from "react";
import { twMerge as cn } from "tailwind-merge";
import { MediaItemControls } from "./item-controls";
import { MapLocationPicker } from "./map-location-picker";
import { MediaScene, mediaPreviewFrameClass } from "./scene";
import { MediaThumbnail } from "./thumbnail";
import {
  acceptsFile,
  type ComposerMediaItem,
  getMediaKind,
  getMediaLocation,
  type MediaDraft,
  type MediaLocation,
  type MediaPreparationStatus,
  type PreparedMedia,
  type RenderLocationPicker,
} from "./types";
import { usePrepareMediaImages } from "./use-prepare-media-images";

export type {
  ComposerMediaItem,
  ImageMarker,
  MediaDraft,
  MediaLocation,
  PreparedMedia,
  RenderLocationPicker,
} from "./types";

const noItems: ComposerMediaItem[] = [];

function applyLocation(
  item: ComposerMediaItem,
  location: MediaLocation
): ComposerMediaItem {
  if (item.type === "new") {
    return { ...item, data: { ...item.data, ...location } };
  }
  return { ...item, data: { ...item.data, ...location } };
}
export interface MediaComposerProps {
  accept?: string;
  addLabel?: string;
  canEditLocation?: (item: ComposerMediaItem) => boolean;
  canEditVisibility?: (item: ComposerMediaItem) => boolean;
  className?: string;
  defaultIsPrivate?: boolean;
  disabled?: boolean;
  enableImageMarkers?: boolean;
  mapBaseUrl?: string;
  mode?: "upload" | "edit-single";
  onChange: Dispatch<SetStateAction<MediaDraft>>;
  preparationStatuses?: ReadonlyMap<File, MediaPreparationStatus>;
  prepareFiles?: (files: File[]) => PreparedMedia[];
  previewBlurHashes?: ReadonlyMap<File, string>;
  previewThumbnails?: ReadonlyMap<File, Blob>;
  readLocation?: (file: File) => Promise<MediaLocation | null | undefined>;
  renderLocationPicker?: RenderLocationPicker;
  showExistingBadge?: boolean;
  value: MediaDraft;
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Keep the upload and existing-item editor paths visibly coordinated.
export function MediaComposer({
  value,
  mode = "upload",
  onChange,
  disabled = false,
  defaultIsPrivate,
  enableImageMarkers = true,
  accept,
  canEditLocation,
  canEditVisibility,
  showExistingBadge = false,
  addLabel = "添加文件",
  prepareFiles,
  previewBlurHashes: providedBlurHashes,
  previewThumbnails: providedThumbnails,
  preparationStatuses: providedStatuses,
  readLocation,
  renderLocationPicker,
  mapBaseUrl,
  className,
}: MediaComposerProps) {
  const [selectedId, setSelectedId] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );
  const { items, markers } = value;
  const editSingle = mode === "edit-single";
  const builtIn = usePrepareMediaImages(
    providedStatuses || editSingle ? noItems : items
  );
  const preparationStatuses = providedStatuses ?? builtIn.preparationStatuses;
  const previewBlurHashes = providedBlurHashes ?? builtIn.previewBlurHashes;
  const previewThumbnails = providedThumbnails ?? builtIn.previewThumbnails;
  function isPreparing(item: ComposerMediaItem) {
    return Boolean(
      preparationStatuses &&
        item.type === "new" &&
        item.data.file.type.startsWith("image/") &&
        preparationStatuses.get(item.data.file) !== "settled"
    );
  }

  const selectable = items.filter((item) => !isPreparing(item));
  const selected = editSingle
    ? items[0]
    : (selectable.find((item) => item.id === selectedId) ?? selectable[0]);

  function add(files: File[]) {
    if (disabled || editSingle) {
      return;
    }
    const valid = files.filter((file) => acceptsFile(file, accept));
    if (!valid.length) {
      return;
    }
    const prepared: PreparedMedia[] = prepareFiles
      ? prepareFiles(valid)
      : valid.map((file) => ({ file }));
    const added = prepared.map(
      (data) =>
        ({
          data:
            defaultIsPrivate === undefined
              ? data
              : { ...data, isPrivate: data.isPrivate ?? defaultIsPrivate },
          id: crypto.randomUUID(),
          type: "new",
        }) satisfies ComposerMediaItem
    );
    if (!added.length) {
      return;
    }
    onChange((prev) => ({ ...prev, items: [...prev.items, ...added] }));
    if (readLocation) {
      Promise.all(
        added
          .filter(({ data }) => getMediaKind(data.file.type) !== "file")
          .map(async ({ id, data: { file } }) => {
            try {
              return [
                id,
                { file, location: await readLocation(file) },
              ] as const;
            } catch {
              return [id, { file, location: null }] as const;
            }
          })
      ).then((rows) => {
        const positions = new Map<
          string,
          { file: File; location?: MediaLocation | null }
        >(rows);
        onChange((prev) => {
          let changed = false;
          const updatedItems = prev.items.map((item) => {
            if (item.type !== "new") {
              return item;
            }
            const update = positions.get(item.id);
            if (
              !update?.location ||
              update.file !== item.data.file ||
              getMediaLocation(item.data)
            ) {
              return item;
            }
            changed = true;
            return applyLocation(item, update.location);
          });
          return changed ? { ...prev, items: updatedItems } : prev;
        });
      });
    }
  }

  function remove(id: string) {
    onChange((prev) => {
      const nextMarkers = { ...prev.markers };
      delete nextMarkers[id];
      return {
        items: prev.items.filter((item) => item.id !== id),
        markers: nextMarkers,
      };
    });
  }

  function move(id: string, delta: number) {
    onChange((prev) => {
      const from = prev.items.findIndex((item) => item.id === id);
      const to = from + delta;
      return from >= 0 && to >= 0 && to < prev.items.length
        ? { ...prev, items: arrayMove(prev.items, from, to) }
        : prev;
    });
  }

  function sort({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) {
      return;
    }
    onChange((prev) => {
      const from = prev.items.findIndex((item) => item.id === active.id);
      const to = prev.items.findIndex((item) => item.id === over.id);
      return from >= 0 && to >= 0
        ? { ...prev, items: arrayMove(prev.items, from, to) }
        : prev;
    });
  }

  function setLocation(id: string, location: MediaLocation) {
    onChange((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id ? applyLocation(item, location) : item
      ),
    }));
  }

  function getPrivacy(item: ComposerMediaItem): boolean | undefined {
    if (defaultIsPrivate === undefined) {
      return;
    }
    if (item.type === "new") {
      return item.data.isPrivate ?? defaultIsPrivate;
    }
    if (canEditVisibility?.(item)) {
      return item.data.isPrivate;
    }
  }

  function setPrivacy(id: string, isPrivate: boolean) {
    onChange((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== id || getPrivacy(item) === undefined) {
          return item;
        }
        if (item.type === "new") {
          return { ...item, data: { ...item.data, isPrivate } };
        }
        return { ...item, data: { ...item.data, isPrivate } };
      }),
    }));
  }

  const locationPicker =
    renderLocationPicker ??
    (mapBaseUrl
      ? (options: Parameters<RenderLocationPicker>[0]) => (
          <MapLocationPicker {...options} baseUrl={mapBaseUrl} />
        )
      : undefined);
  const AddIcon = accept === "image/*,video/*" ? ImagePlus : FilePlus;
  function dropFiles(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    add(Array.from(event.dataTransfer.files));
  }

  function blockFileDrop(event: DragEvent<HTMLElement>) {
    if (Array.from(event.dataTransfer.types).includes("Files")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  return (
    <Tooltip.Provider delayDuration={240}>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: Only rejects file drops. */}
      <section
        aria-label={editSingle ? "编辑照片" : "媒体"}
        className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2.5 rounded-xl border border-border/70 bg-card ${className ?? ""}`}
        data-media-composer-mode={mode}
        onDragOver={editSingle ? blockFileDrop : undefined}
        onDrop={editSingle ? blockFileDrop : undefined}
      >
        {selected ? (
          <MediaScene
            disabled={disabled}
            enableImageMarkers={enableImageMarkers}
            item={selected}
            key={`${selected.id}:${enableImageMarkers}`}
            markers={enableImageMarkers ? markers[selected.id] : undefined}
            onChange={(points) =>
              onChange((prev) => ({
                ...prev,
                markers: { ...prev.markers, [selected.id]: points },
              }))
            }
            previewBlurHash={
              selected.type === "new"
                ? previewBlurHashes?.get(selected.data.file)
                : selected.data.blurhash
            }
          />
        ) : (
          <div className="col-span-2 row-start-1 min-w-0">
            {items.length > 0 || editSingle ? (
              <div aria-hidden className={mediaPreviewFrameClass} />
            ) : (
              <button
                className={cn(
                  mediaPreviewFrameClass,
                  "w-full cursor-pointer text-muted-foreground transition-colors hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2 disabled:cursor-not-allowed"
                )}
                data-empty-media-preview
                disabled={disabled}
                onClick={() => inputRef.current?.click()}
                onDragOver={(event) => {
                  if (!disabled) {
                    event.preventDefault();
                  }
                }}
                onDrop={dropFiles}
                type="button"
              >
                <span className="flex flex-col items-center gap-2.5">
                  <span className="grid size-11 place-items-center rounded-xl border border-border/80 bg-background/70">
                    <AddIcon aria-hidden size={20} strokeWidth={1.6} />
                  </span>
                  <span className="font-medium text-sm">{addLabel}</span>
                  <span className="text-muted-foreground text-xs">
                    点击选择，或拖拽到这里
                  </span>
                </span>
              </button>
            )}
          </div>
        )}
        {editSingle ? (
          selected && (
            <div
              className="col-span-2 row-start-2 flex flex-wrap items-center gap-2 px-3 pb-3 empty:hidden sm:px-4"
              data-media-edit-controls
            >
              <MediaItemControls
                defaultIsPrivate={defaultIsPrivate}
                disabled={disabled}
                inline
                item={selected}
                onLocation={setLocation}
                onPrivacyChange={setPrivacy}
                privacy={getPrivacy(selected)}
                renderLocationPicker={
                  canEditLocation?.(selected) === false
                    ? undefined
                    : locationPicker
                }
              />
            </div>
          )
        ) : (
          <>
            <input
              accept={accept}
              aria-label={addLabel}
              className="sr-only"
              disabled={disabled}
              multiple
              onChange={(event) => {
                add(Array.from(event.currentTarget.files ?? []));
                event.currentTarget.value = "";
              }}
              ref={inputRef}
              tabIndex={-1}
              type="file"
            />
            <div
              className={
                items.length
                  ? "col-span-2 row-start-2 min-w-0 px-3 pb-3 sm:px-4 sm:pb-4"
                  : "hidden"
              }
            >
              <DndContext
                collisionDetection={closestCenter}
                onDragEnd={sort}
                sensors={sensors}
              >
                <SortableContext
                  items={items.map((item) => item.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  <div className="flex flex-nowrap gap-2 overflow-x-auto overscroll-x-contain p-1">
                    {items.map((item, index) => (
                      <MediaThumbnail
                        canMoveEarlier={index > 0}
                        canMoveLater={index < items.length - 1}
                        defaultIsPrivate={defaultIsPrivate}
                        disabled={disabled}
                        item={item}
                        key={item.id}
                        markerCount={
                          enableImageMarkers
                            ? (markers[item.id]?.length ?? 0)
                            : 0
                        }
                        onLocation={setLocation}
                        onMove={move}
                        onPrivacyChange={setPrivacy}
                        onRemove={remove}
                        onSelect={setSelectedId}
                        preparing={isPreparing(item)}
                        privacy={getPrivacy(item)}
                        renderLocationPicker={
                          canEditLocation?.(item) === false
                            ? undefined
                            : locationPicker
                        }
                        selected={selected?.id === item.id}
                        showExistingBadge={
                          showExistingBadge && item.type === "existing"
                        }
                        thumbnail={
                          item.type === "new"
                            ? previewThumbnails.get(item.data.file)
                            : undefined
                        }
                      />
                    ))}
                    {items.length > 0 && (
                      <button
                        aria-label={addLabel}
                        className="grid size-20 shrink-0 cursor-pointer place-items-center rounded-lg border border-dashed text-muted-foreground hover:bg-muted disabled:cursor-not-allowed sm:size-[5.5rem]"
                        disabled={disabled}
                        onClick={() => inputRef.current?.click()}
                        onDragOver={(event) => {
                          if (!disabled) {
                            event.preventDefault();
                          }
                        }}
                        onDrop={dropFiles}
                        type="button"
                      >
                        <Plus aria-hidden size={20} />
                      </button>
                    )}
                  </div>
                </SortableContext>
              </DndContext>
            </div>
          </>
        )}
      </section>
    </Tooltip.Provider>
  );
}

export { MapLocationPicker } from "./map-location-picker";
export { type PreparedMediaUpload, prepareMediaUpload } from "./prepare-media";
export type { MediaPreparationStatus } from "./types";
export { acceptsFile, getMediaKind, getMediaLocation } from "./types";
export { type UploadMediaBatch, uploadMediaDraft } from "./upload-media-draft";
export { usePrepareMediaImages } from "./use-prepare-media-images";
