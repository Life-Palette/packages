// biome-ignore-all lint/performance/noJsxPropsBind: Thumbnail actions are bound to their own attachment and rendered menu state.
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type EosImage, registerComponents } from "@eosjs/ui";
import {
  ArrowLeft,
  ArrowRight,
  EllipsisVertical,
  LoaderCircle,
  Play,
  Tag,
  X,
} from "lucide-react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { FileTypeIcon } from "./file-type-icon";
import { MediaItemControls } from "./item-controls";
import {
  type ComposerMediaItem,
  getMediaKind,
  type MediaLocation,
  type RenderLocationPicker,
} from "./types";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui";

registerComponents();

const thumbnailBadgeClass =
  "pointer-events-none absolute bottom-1 left-1 rounded-sm bg-background/65 text-foreground";

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Media states and badges share one accessible tile.
export function MediaThumbnail({
  item,
  selected,
  preparing,
  thumbnail,
  disabled,
  markerCount,
  canMoveEarlier,
  canMoveLater,
  onSelect,
  onMove,
  onRemove,
  onLocation,
  privacy,
  defaultIsPrivate,
  showExistingBadge,
  onPrivacyChange,
  renderLocationPicker,
}: {
  item: ComposerMediaItem;
  selected: boolean;
  preparing: boolean;
  thumbnail?: Blob;
  disabled: boolean;
  markerCount: number;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  onSelect: (id: string) => void;
  onMove: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onLocation: (id: string, location: MediaLocation) => void;
  privacy?: boolean;
  defaultIsPrivate?: boolean;
  showExistingBadge: boolean;
  onPrivacyChange: (id: string, isPrivate: boolean) => void;
  renderLocationPicker?: RenderLocationPicker;
}) {
  const existingBadgeId = useId();
  const type = item.type === "new" ? item.data.file.type : item.data.type;
  const kind = getMediaKind(type);
  // Do not decode the original tile while preprocessing. Use the small blob
  // once it exists; only failed/unsupported thumbnail generation falls back.
  const localBlob =
    item.type === "new" && kind !== "file" && !preparing
      ? kind === "image"
        ? (thumbnail ?? item.data.file)
        : item.data.file
      : undefined;
  const [objectSource, setObjectSource] = useState<{
    blob: Blob;
    url: string;
  }>();
  useEffect(() => {
    if (!localBlob) {
      return;
    }
    const url = URL.createObjectURL(localBlob);
    setObjectSource({ blob: localBlob, url });
    return () => URL.revokeObjectURL(url);
  }, [localBlob]);
  const { listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ disabled, id: item.id });
  const style = {
    opacity: isDragging ? 0.5 : 1,
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const source =
    item.type === "new"
      ? objectSource?.blob === localBlob
        ? objectSource?.url
        : undefined
      : (item.data.thumbnailUrl ?? item.data.url);
  const name = item.type === "new" ? item.data.file.name : item.data.name;
  const fileLabel =
    name.match(/^.+\.([a-z0-9]{1,6})$/i)?.[1]?.toUpperCase() ?? "文件";
  const isVideo = kind === "video";
  const usesImage =
    kind === "image" ||
    (isVideo && item.type === "existing" && Boolean(item.data.thumbnailUrl));
  const image = useRef<EosImage>(null);
  const [settledSource, setSettledSource] = useState<string>();
  const isPending =
    preparing || (usesImage && (!source || settledSource !== source));
  useEffect(() => {
    const node = image.current;
    if (!(node && source)) {
      return;
    }
    const finish = () => setSettledSource(source);
    node.addEventListener("load", finish);
    node.addEventListener("error", finish);
    return () => {
      node.removeEventListener("load", finish);
      node.removeEventListener("error", finish);
    };
  }, [source, usesImage]);
  const removeItem = () => onRemove(item.id);
  const mediaPreview =
    kind === "file" ? (
      <div
        aria-hidden
        className="grid h-full w-full place-items-center text-muted-foreground"
        data-generic-file-tile
      >
        <FileTypeIcon name={name} type={type} />
      </div>
    ) : source ? (
      isVideo && (item.type === "new" || !item.data.thumbnailUrl) ? (
        <video
          className="h-full w-full object-cover"
          preload="metadata"
          src={source}
        >
          <track kind="captions" label="视频" src="data:text/vtt,WEBVTT" />
        </video>
      ) : (
        <eos-image
          alt={name}
          className="block h-full w-full"
          object-fit="cover"
          ref={image}
          show-delay={0}
          src={source}
          style={{ "--eos-image-radius": "0px" } as CSSProperties}
        >
          <span aria-hidden slot="loading" />
        </eos-image>
      )
    ) : null;
  return (
    <div className="w-20 shrink-0 sm:w-[5.5rem]" ref={setNodeRef} style={style}>
      <div
        className={`group relative aspect-square overflow-hidden rounded-lg bg-muted ${selected ? "ring-1 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
        data-media-tile
      >
        {mediaPreview}
        <button
          aria-busy={isPending}
          aria-describedby={showExistingBadge ? existingBadgeId : undefined}
          aria-label={
            item.type === "new" ? item.data.file.name : item.data.name
          }
          aria-pressed={selected}
          className="absolute inset-0 w-full cursor-pointer touch-pan-x focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing"
          disabled={disabled || isPending}
          onClick={() => onSelect?.(item.id)}
          onPointerDown={(event) => listeners?.onPointerDown?.(event)}
          type="button"
        />
        {isPending && (
          <span
            aria-label="正在处理图片"
            className="pointer-events-none absolute inset-0 grid place-items-center bg-background/45 text-foreground"
            data-thumbnail-processing
            role="status"
          >
            <LoaderCircle
              aria-hidden
              className="motion-safe:animate-spin"
              size={18}
            />
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="文件操作"
            className="group/more absolute top-0 right-0 grid size-9 cursor-pointer place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-ring disabled:cursor-not-allowed"
            disabled={disabled}
          >
            <span
              aria-hidden
              className="pointer-events-none grid size-[18px] place-items-center rounded-sm bg-background/75 text-foreground group-hover/more:bg-accent group-hover/more:text-accent-foreground group-focus-visible/more:bg-accent"
            >
              <EllipsisVertical size={12} strokeWidth={2} />
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem
              disabled={!canMoveEarlier}
              onSelect={() => onMove?.(item.id, -1)}
            >
              <ArrowLeft />
              前移
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!canMoveLater}
              onSelect={() => onMove?.(item.id, 1)}
            >
              <ArrowRight />
              后移
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={removeItem} variant="destructive">
              <X />
              移除
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {showExistingBadge && (
          <span
            className="pointer-events-none absolute top-1 left-1 whitespace-nowrap rounded-sm bg-background/85 px-1.5 py-0.5 font-medium text-[10px] text-foreground leading-none"
            data-thumbnail-existing
            id={existingBadgeId}
          >
            已上传
          </span>
        )}
        {isVideo && (
          <span
            aria-label="视频"
            className={`${thumbnailBadgeClass}grid size-4 place-items-center`}
            data-thumbnail-video-badge
            role="img"
          >
            <Play aria-hidden size={9} strokeWidth={2} />
          </span>
        )}
        {kind === "file" && (
          <span
            aria-hidden
            className={
              thumbnailBadgeClass +
              "flex h-4 items-center px-1 font-medium text-[9px] leading-none"
            }
            data-thumbnail-file-badge
          >
            {fileLabel}
          </span>
        )}
        {kind === "image" && markerCount > 0 && (
          <div className="pointer-events-none absolute bottom-1 left-1 flex items-center gap-1 rounded bg-background/95 px-1.5 py-1 text-[11px] text-foreground leading-none ring-1 ring-border">
            <span
              aria-label={`${String(markerCount)} 个标记`}
              className="flex items-center gap-0.5 tabular-nums"
              data-thumbnail-marker-count={markerCount}
              role="img"
            >
              <Tag aria-hidden size={11} />
              {markerCount}
            </span>
          </div>
        )}
      </div>
      {kind === "file" && (
        <p
          className="mt-1 truncate px-0.5 text-center text-muted-foreground text-xs"
          title={name}
        >
          {name}
        </p>
      )}
      <MediaItemControls
        defaultIsPrivate={defaultIsPrivate}
        disabled={disabled}
        item={item}
        onLocation={onLocation}
        onPrivacyChange={onPrivacyChange}
        privacy={privacy}
        renderLocationPicker={renderLocationPicker}
      />
    </div>
  );
}
