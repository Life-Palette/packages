// biome-ignore-all lint/performance/noJsxPropsBind: Dialog callbacks intentionally capture the current location selection and retry state.
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { getMediaLocation, type MediaLocation } from "./types";
import { Button } from "./ui";

export function MapLocationPicker({
  baseUrl,
  initialLocation,
  onClose,
  onLocationSelect,
}: {
  baseUrl: string;
  initialLocation?: MediaLocation;
  onClose: () => void;
  onLocationSelect: (location: MediaLocation) => void;
}) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const [selection, setSelection] = useState(initialLocation);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const url = new URL("embed", baseUrl.replace(/\/?$/, "/"));
  url.searchParams.set("parentOrigin", window.location.origin);
  url.searchParams.set("attempt", String(attempt));
  const { origin, href } = url;
  useEffect(() => {
    const timeout = window.setTimeout(() => setFailed(true), 20_000);
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== origin ||
        event.source !== iframe.current?.contentWindow ||
        event.data?.channel !== "lifepalette-map"
      ) {
        return;
      }
      if (event.data.type === "embed-ready") {
        window.clearTimeout(timeout);
        setFailed(false);
        setReady(true);
        iframe.current?.contentWindow?.postMessage(
          {
            channel: "lifepalette-map",
            options: {
              interactive: true,
              location: initialLocation,
              mode: "picker",
              showGallery: false,
            },
            type: "map-init",
          },
          origin
        );
      } else if (event.data.type === "location-select") {
        const value = event.data.location;
        if (value && typeof value === "object") {
          const location = getMediaLocation(value);
          if (location) {
            setSelection(location);
          }
        }
      }
    };
    window.addEventListener("message", receive);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", receive);
    };
  }, [href, origin, initialLocation]);

  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/20" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex h-[min(600px,90dvh)] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-xl bg-popover p-4 text-popover-foreground shadow-lg outline-none sm:max-w-4xl"
        >
          <Dialog.Title className="font-medium text-base">
            选择地理位置
          </Dialog.Title>
          <div className="relative min-h-0 flex-1">
            <iframe
              className="h-full w-full border-0"
              ref={iframe}
              src={href}
              title="选择地理位置"
            />
            {failed && (
              <div className="absolute inset-0 grid place-items-center bg-background">
                <Button
                  onClick={() => {
                    setFailed(false);
                    setReady(false);
                    setAttempt((n) => n + 1);
                  }}
                  type="button"
                  variant="outline"
                >
                  重试地图
                </Button>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <Dialog.Close asChild>
              <Button type="button" variant="outline">
                取消
              </Button>
            </Dialog.Close>
            <Button
              disabled={!(ready && selection)}
              onClick={() => {
                if (selection) {
                  onLocationSelect(selection);
                  onClose();
                }
              }}
              type="button"
            >
              确认选择
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
