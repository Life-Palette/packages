// biome-ignore-all lint/performance/noJsxPropsBind: Pointer handlers capture the visible marker and commit only after the drag completes.
import { type EosImage, registerComponents } from "@eosjs/ui";
import { LoaderCircle, Pencil, Plus, Tag, Trash2 } from "lucide-react";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { FileTypeIcon } from "./file-type-icon";
import {
  type ComposerMediaItem,
  getMediaKind,
  type ImageMarker,
} from "./types";
import { Button, Input } from "./ui";

registerComponents();

export const mediaPreviewFrameClass =
  "relative flex h-[var(--media-stage-height)] items-center justify-center overflow-hidden rounded-[11px] bg-muted/35 [--media-stage-height:var(--media-composer-preview-height,16rem)] sm:[--media-stage-height:var(--media-composer-preview-height,20rem)] xl:[--media-stage-height:var(--media-composer-preview-height,25rem)]";

const emptyMarkers: ImageMarker[] = [];
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: Coordinate preview modes and pointer capture in a single scene lifecycle.
export function MediaScene({
  item,
  markers = [],
  enableImageMarkers,
  previewBlurHash,
  disabled,
  onChange,
}: {
  item: ComposerMediaItem;
  markers?: ImageMarker[];
  enableImageMarkers: boolean;
  previewBlurHash?: string;
  disabled: boolean;
  onChange: (markers: ImageMarker[]) => void;
}) {
  const type = item.type === "new" ? item.data.file.type : item.data.type;
  const kind = getMediaKind(type);
  const localFile =
    item.type === "new" && kind !== "file" ? item.data.file : undefined;
  const [objectURL, setObjectURL] = useState("");
  useEffect(() => {
    if (!localFile) {
      return;
    }
    const url = URL.createObjectURL(localFile);
    setObjectURL(url);
    return () => URL.revokeObjectURL(url);
  }, [localFile]);
  const src = item.type === "existing" ? item.data.url : objectURL;
  const name = item.type === "existing" ? item.data.name : item.data.file.name;
  const [ratio, setRatio] = useState<number>();
  const [broken, setBroken] = useState(false);
  const [mode, setMode] = useState(false);
  const [draft, setDraft] = useState<ImageMarker>();
  const [active, setActive] = useState<string>();
  const [editDetails, setEditDetails] = useState(false);
  const img = useRef<EosImage>(null);
  const drag = useRef<{
    id: string;
    pointerId: number;
    host: HTMLElement;
    width: number;
    height: number;
    px: number;
    py: number;
    x: number;
    y: number;
    nextX: number;
    nextY: number;
    moved: boolean;
    frame: number | null;
  } | null>(null);
  useEffect(
    () => () => {
      const state = drag.current;
      if (state && state.frame !== null) {
        cancelAnimationFrame(state.frame);
      }
      drag.current = null;
    },
    []
  );
  const suppressClick = useRef(false);
  const selected = markers.find((point) => point.id === active);
  const editing = draft ?? (editDetails ? selected : undefined);
  const isImage = kind === "image";
  // Cached EOS images can emit load before passive effects run on dialog reopen.
  useLayoutEffect(() => {
    const host = img.current;
    if (!(host && src && isImage)) {
      return;
    }
    const setImageSize = (width?: number, height?: number) => {
      if (width && height && width > 0 && height > 0) {
        setRatio(width / height);
      }
    };
    const onLoad = (event: Event) => {
      const size = (event as CustomEvent<{ width: number; height: number }>)
        .detail;
      setImageSize(size?.width, size?.height);
    };
    const onError = () => setBroken(true);
    host.addEventListener("load", onLoad);
    host.addEventListener("error", onError);
    // Also cover a decode that finished before React took ownership of this host.
    const decoded =
      host.shadowRoot?.querySelector<HTMLImageElement>(".main-image");
    if (decoded?.complete) {
      setImageSize(decoded.naturalWidth, decoded.naturalHeight);
    }
    return () => {
      host.removeEventListener("load", onLoad);
      host.removeEventListener("error", onError);
    };
  }, [src, isImage]);
  function position(px: number, py: number) {
    const rect = img.current?.getBoundingClientRect();
    if (!(rect?.width && rect.height)) {
      return;
    }
    return {
      x: clamp((px - rect.left) / rect.width),
      y: clamp((py - rect.top) / rect.height),
    };
  }
  function change(marker: ImageMarker) {
    if (marker.id === draft?.id) {
      setDraft(marker);
    } else {
      onChange(
        markers.map((point) => (point.id === marker.id ? marker : point))
      );
    }
  }
  function place(next: { x: number; y: number }) {
    if (
      disabled ||
      !mode ||
      !ratio ||
      broken ||
      draft ||
      markers.length >= 30
    ) {
      return;
    }
    setActive(undefined);
    setEditDetails(false);
    setDraft({ ...next, id: crypto.randomUUID(), label: "" });
  }
  function finish() {
    if (!draft?.label.trim()) {
      return;
    }
    onChange([...markers, { ...draft, label: draft.label.trim() }]);
    setActive(draft.id);
    setEditDetails(false);
    setDraft(undefined);
  }
  function move(event: PointerEvent<HTMLButtonElement>, point: ImageMarker) {
    const state = drag.current;
    if (
      disabled ||
      !state ||
      state.id !== point.id ||
      state.pointerId !== event.pointerId
    ) {
      return;
    }
    const dx = event.clientX - state.px;
    const dy = event.clientY - state.py;
    if (!state.moved && Math.hypot(dx, dy) < 4) {
      return;
    }
    state.moved = true;
    state.nextX = clamp(state.x + dx / state.width);
    state.nextY = clamp(state.y + dy / state.height);
    if (state.frame !== null) {
      return;
    }
    // Move just the marker each frame; committing on release avoids rerendering
    // the composer and updating the custom element's layout on every event.
    state.frame = requestAnimationFrame(() => {
      state.frame = null;
      state.host.style.translate = `${(state.nextX - state.x) * state.width}px ${(state.nextY - state.y) * state.height}px`;
    });
  }

  function endDrag(
    event: PointerEvent<HTMLButtonElement>,
    point: ImageMarker,
    commit: boolean
  ) {
    const state = drag.current;
    if (
      !state ||
      state.id !== point.id ||
      state.pointerId !== event.pointerId
    ) {
      return;
    }
    drag.current = null;
    if (state.frame !== null) {
      cancelAnimationFrame(state.frame);
    }
    suppressClick.current = state.moved;
    if (commit && !disabled && state.moved) {
      // Reflect the settled position before removing the transient translation.
      state.host.setAttribute("x", String(state.nextX));
      state.host.setAttribute("y", String(state.nextY));
      change({ ...point, x: state.nextX, y: state.nextY });
    }
    state.host.style.removeProperty("translate");
  }

  return (
    <div className="contents">
      <div className="col-span-2 row-start-1 min-w-0">
        <div className={mediaPreviewFrameClass}>
          {isImage && previewBlurHash && (
            <eos-image
              aria-hidden
              className="pointer-events-none absolute inset-0 h-full w-full opacity-35 dark:opacity-25"
              data-preview-blurhash
              object-fit="cover"
              src={previewBlurHash}
              src-type="blurhash"
              style={
                {
                  "--eos-image-radius": "0px",
                  background: "transparent",
                } as CSSProperties
              }
            >
              <span aria-hidden slot="loading" />
            </eos-image>
          )}
          {isImage && !broken && src ? (
            <div
              className={mode ? "relative cursor-crosshair" : "relative"}
              style={{
                width: `min(100%, calc(var(--media-stage-height) * ${ratio ?? 1.5}))`,
              }}
            >
              <eos-scene
                aria-label={name}
                style={
                  {
                    "--eos-scene-aspect-ratio": ratio || 1.5,
                    "--eos-scene-radius": "10px",
                    background: "transparent",
                    border: 0,
                  } as CSSProperties
                }
              >
                {/* The scene tightly fits the decoded image, so points never use letterbox coordinates. */}
                <div className="relative" slot="content">
                  <eos-image
                    alt={name}
                    className="block h-full w-full select-none"
                    object-fit="contain"
                    ref={img}
                    show-delay={0}
                    src={src}
                    style={
                      {
                        "--eos-image-radius": "0px",
                        background: "transparent",
                      } as CSSProperties
                    }
                  >
                    <span
                      aria-label="正在加载图片"
                      role="status"
                      slot="loading"
                    >
                      <LoaderCircle
                        aria-hidden
                        className="motion-safe:animate-spin"
                        size={18}
                      />
                    </span>
                  </eos-image>
                  {mode &&
                    ratio !== undefined &&
                    !draft &&
                    markers.length < 30 && (
                      <button
                        aria-label="选择标记位置"
                        className="absolute inset-0 w-full cursor-crosshair focus-visible:outline-2 focus-visible:outline-inset"
                        data-marker-placement
                        disabled={disabled}
                        onClick={(event) => {
                          const next =
                            event.detail === 0
                              ? { x: 0.5, y: 0.5 }
                              : position(event.clientX, event.clientY);
                          if (next) {
                            place(next);
                          }
                        }}
                        type="button"
                      />
                    )}
                </div>
                {[...markers, ...(draft ? [draft] : [])].map((point, index) => (
                  <eos-scene-item
                    anchor="center"
                    key={point.id}
                    x={point.x}
                    y={point.y}
                    z-index={
                      active === point.id || draft?.id === point.id ? 2 : 1
                    }
                  >
                    <button
                      aria-label={point.label || "新标记"}
                      aria-pressed={
                        active === point.id || draft?.id === point.id
                      }
                      className={`grid size-8 touch-none place-items-center rounded-full border-2 border-white font-semibold text-xs shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 ${active === point.id || draft?.id === point.id ? "bg-primary text-primary-foreground" : "bg-black/70 text-white"} cursor-grab active:cursor-grabbing`}
                      disabled={disabled}
                      onClick={() => {
                        if (suppressClick.current) {
                          suppressClick.current = false;
                          return;
                        }
                        if (!draft) {
                          setEditDetails(false);
                          setActive(active === point.id ? undefined : point.id);
                        }
                      }}
                      onLostPointerCapture={(event) =>
                        endDrag(event, point, false)
                      }
                      onPointerCancel={(event) => endDrag(event, point, false)}
                      onPointerDown={(event) => {
                        suppressClick.current = false;
                        if (
                          !event.isPrimary ||
                          (draft && draft.id !== point.id) ||
                          event.button !== 0
                        ) {
                          return;
                        }
                        const rect = img.current?.getBoundingClientRect();
                        const host = event.currentTarget.parentElement;
                        if (!(host && rect?.width && rect.height)) {
                          return;
                        }
                        drag.current = {
                          frame: null,
                          height: rect.height,
                          host,
                          id: point.id,
                          moved: false,
                          nextX: point.x,
                          nextY: point.y,
                          pointerId: event.pointerId,
                          px: event.clientX,
                          py: event.clientY,
                          width: rect.width,
                          x: point.x,
                          y: point.y,
                        };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => move(event, point)}
                      onPointerUp={(event) => endDrag(event, point, true)}
                      type="button"
                    >
                      {index + 1}
                      {point.label.trim() && (
                        <span
                          className={`pointer-events-none absolute top-1/2 max-w-28 -translate-y-1/2 truncate rounded-md bg-black/80 px-2 py-1 text-white shadow-sm sm:max-w-44 ${point.x > 0.5 ? "right-full mr-1" : "left-full ml-1"}`}
                          data-marker-label
                        >
                          {point.label}
                        </span>
                      )}
                    </button>
                  </eos-scene-item>
                ))}
              </eos-scene>
            </div>
          ) : kind === "video" && src ? (
            <video
              className="max-h-full max-w-full rounded-lg object-contain"
              controls
              playsInline
              src={src}
            >
              <track kind="captions" label="视频" src="data:text/vtt,WEBVTT" />
            </video>
          ) : kind === "file" ? (
            <div
              className="flex min-w-0 flex-col items-center gap-3 p-6 text-muted-foreground"
              data-generic-file-preview
            >
              <FileTypeIcon name={name} size={32} type={type} />
              <p className="max-w-full break-all text-center font-medium text-foreground text-sm">
                {name}
              </p>
            </div>
          ) : broken ? (
            <p className="text-muted-foreground text-sm">无法预览此图片</p>
          ) : (
            <span aria-label="正在加载图片" role="status">
              <LoaderCircle
                aria-hidden
                className="motion-safe:animate-spin"
                size={18}
              />
            </span>
          )}
        </div>
        <div
          className={
            kind === "file"
              ? "hidden"
              : "mt-2 flex min-w-0 items-center justify-between gap-2 px-3 sm:px-4"
          }
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <p
              className="min-w-0 truncate text-muted-foreground text-xs"
              title={name}
            >
              {name}
            </p>
          </div>
          {isImage && enableImageMarkers && (
            <Button
              aria-pressed={mode}
              className="shrink-0 whitespace-nowrap"
              disabled={disabled || !ratio || broken || !!draft}
              onClick={() => {
                setMode(!mode);
              }}
              size="sm"
              type="button"
              variant={mode ? "secondary" : "outline"}
            >
              <Tag size={16} />
              {mode ? "退出标记" : "标记图片"}
            </Button>
          )}
        </div>
      </div>
      <div className="col-span-2 row-start-3 space-y-3 px-3 pb-3 empty:hidden sm:px-4 sm:pb-4">
        {mode && !editing && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground text-xs">
              {markers.length >= 30 ? "每张图最多 30 个标记" : "点图添加"}
            </p>
            <Button
              className="sr-only focus-visible:not-sr-only"
              disabled={disabled || markers.length >= 30}
              onClick={() => place({ x: 0.5, y: 0.5 })}
              size="sm"
              type="button"
              variant="ghost"
            >
              <Plus size={16} />
              在中心添加
            </Button>
          </div>
        )}
        {editing ? (
          <div className="space-y-2 border-t pt-3">
            <Input
              aria-label="标记名称"
              disabled={disabled}
              maxLength={80}
              onChange={(event) =>
                change({ ...editing, label: event.target.value })
              }
              onKeyDown={(event) => {
                if (draft && event.key === "Enter") {
                  finish();
                }
              }}
              placeholder="标记名称"
              value={editing.label}
            />
            <Input
              aria-label="标记说明"
              disabled={disabled}
              maxLength={500}
              onChange={(event) =>
                change({ ...editing, description: event.target.value })
              }
              placeholder="说明（选填）"
              value={editing.description ?? ""}
            />
            <div className="flex justify-end gap-2">
              {draft ? (
                <>
                  <Button
                    disabled={disabled}
                    onClick={() => setDraft(undefined)}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    取消
                  </Button>
                  <Button
                    disabled={disabled || !draft.label.trim()}
                    onClick={finish}
                    size="sm"
                    type="button"
                  >
                    添加标记
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    disabled={disabled}
                    onClick={() => {
                      onChange(
                        markers.filter((point) => point.id !== editing.id)
                      );
                      setActive(undefined);
                      setEditDetails(false);
                    }}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 size={14} />
                    删除标记
                  </Button>
                  <Button
                    disabled={disabled || !editing.label.trim()}
                    onClick={() => setEditDetails(false)}
                    size="sm"
                    type="button"
                  >
                    完成
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : selected ? (
          <div
            className="flex items-start justify-between gap-2 border-t pt-3 text-sm"
            data-marker-details
          >
            <div className="min-w-0">
              <p className="break-words font-medium">{selected.label}</p>
              {selected.description && (
                <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">
                  {selected.description}
                </p>
              )}
            </div>
            <Button
              aria-label="编辑标记"
              disabled={disabled}
              onClick={() => setEditDetails(true)}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Pencil size={14} />
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
