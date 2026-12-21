import { Globe, Lock, MapPin } from "lucide-react";
import { Tooltip } from "radix-ui";
import { useCallback, useState } from "react";
import {
  type ComposerMediaItem,
  getMediaKind,
  getMediaLocation,
  type MediaLocation,
  type RenderLocationPicker,
} from "./types";

interface MediaItemControlsProps {
  defaultIsPrivate?: boolean;
  disabled: boolean;
  inline?: boolean;
  item: ComposerMediaItem;
  onLocation: (id: string, location: MediaLocation) => void;
  onPrivacyChange: (id: string, isPrivate: boolean) => void;
  privacy?: boolean;
  renderLocationPicker?: RenderLocationPicker;
}

function LocationControl({
  disabled,
  inline,
  item,
  onLocation,
  renderLocationPicker,
}: MediaItemControlsProps) {
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const openLocationPicker = useCallback(() => setShowLocationPicker(true), []);
  const type = item.type === "new" ? item.data.file.type : item.data.type;
  if (getMediaKind(type) === "file") {
    return null;
  }
  const initialLocation = getMediaLocation(item.data);
  const controlClass = inline ? "min-h-8 px-3" : "mt-1 min-h-7 w-full";
  if (!renderLocationPicker) {
    return initialLocation ? (
      <span
        className={`${controlClass} flex items-center justify-center gap-1 text-muted-foreground text-xs`}
      >
        <MapPin aria-hidden size={13} />
        已定位
      </span>
    ) : null;
  }

  const locationClass = inline ? "border border-border/70 bg-background" : "";
  const foregroundClass = initialLocation
    ? "font-medium text-foreground"
    : "text-muted-foreground";
  let label = initialLocation ? "已定位" : "未定位";
  if (inline) {
    label = initialLocation ? "编辑位置" : "添加位置";
  }

  return (
    <>
      <button
        aria-label={initialLocation ? "已定位，编辑位置" : "未定位，添加位置"}
        className={`${controlClass} ${locationClass} flex cursor-pointer items-center justify-center gap-1 rounded-md text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed ${foregroundClass}`}
        data-thumbnail-location={initialLocation ? "set" : "missing"}
        disabled={disabled}
        onClick={openLocationPicker}
        type="button"
      >
        <MapPin aria-hidden size={13} />
        {label}
      </button>
      {showLocationPicker &&
        renderLocationPicker({
          initialLocation,
          onClose: () => setShowLocationPicker(false),
          onLocationSelect: (location) => {
            onLocation(item.id, location);
            setShowLocationPicker(false);
          },
        })}
    </>
  );
}

function VisibilityControl({
  defaultIsPrivate,
  disabled,
  inline,
  item,
  onPrivacyChange,
  privacy,
}: MediaItemControlsProps) {
  const togglePrivacy = useCallback(() => {
    if (privacy !== undefined) {
      onPrivacyChange(item.id, !privacy);
    }
  }, [item.id, onPrivacyChange, privacy]);
  if (privacy === undefined) {
    return null;
  }
  const name = item.type === "new" ? item.data.file.name : item.data.name;
  const controlClass = inline ? "min-h-8 px-3" : "mt-1 min-h-7 w-full";
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button
          aria-label={`${name}的私密状态`}
          aria-pressed={privacy}
          className={`${controlClass} flex cursor-pointer items-center justify-center gap-1 rounded-md border border-border/70 bg-background text-foreground text-xs hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50`}
          data-thumbnail-visibility={privacy ? "private" : "public"}
          disabled={disabled}
          onClick={togglePrivacy}
          type="button"
        >
          {privacy ? (
            <Lock aria-hidden size={12} />
          ) : (
            <Globe aria-hidden size={12} />
          )}
          {privacy ? "私密" : "公开"}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          className="z-[70] max-w-56 rounded-lg border border-border/70 bg-popover px-2.5 py-1.5 text-popover-foreground text-xs shadow-md"
          data-thumbnail-visibility-tooltip
          sideOffset={6}
        >
          <p>
            {privacy ? "仅自己可见，点击设为公开" : "公开可见，点击设为私密"}
          </p>
          <p className="mt-0.5 text-muted-foreground">
            {item.type === "new" && defaultIsPrivate
              ? "默认仅自己可见，只调整这一张"
              : "只调整这一张的可见性"}
          </p>
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export function MediaItemControls(props: MediaItemControlsProps) {
  return (
    <>
      <LocationControl {...props} />
      <VisibilityControl {...props} />
    </>
  );
}
