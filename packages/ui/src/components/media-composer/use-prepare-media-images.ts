import { useCallback, useEffect, useRef, useState } from "react";
import { type PreparedMediaUpload, prepareMediaUpload } from "./prepare-media";
import type { ComposerMediaItem, MediaPreparationStatus } from "./types";

type Job = Promise<PreparedMediaUpload | undefined>;

export function usePrepareMediaImages(
  items: ComposerMediaItem[],
  {
    compress = true,
    maxSizeMB = 1,
  }: { compress?: boolean; maxSizeMB?: number } = {}
) {
  const jobs = useRef(new WeakMap<File, Job>());
  const optionsKey = useRef([compress, maxSizeMB] as const);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const selected = useRef(new Set<File>());
  const [previewThumbnails, setPreviewThumbnails] = useState<
    ReadonlyMap<File, Blob>
  >(new Map());
  const [previewBlurHashes, setPreviewBlurHashes] = useState<
    ReadonlyMap<File, string>
  >(new Map());
  const [preparationStatuses, setPreparationStatuses] = useState<
    ReadonlyMap<File, MediaPreparationStatus>
  >(new Map());
  useEffect(() => {
    const changed =
      optionsKey.current[0] !== compress || optionsKey.current[1] !== maxSizeMB;
    if (changed) {
      optionsKey.current = [compress, maxSizeMB];
      jobs.current = new WeakMap();
      setPreviewBlurHashes(new Map());
      setPreviewThumbnails(new Map());
    }
    const cache = jobs.current;
    const next = new Set<File>(
      items.flatMap((item) =>
        item.type === "new" && item.data.file.type.startsWith("image/")
          ? [item.data.file]
          : []
      )
    );
    selected.current = next;
    setPreviewBlurHashes((prev) => {
      if ([...prev.keys()].every((file) => next.has(file))) {
        return prev;
      }
      return new Map([...prev].filter(([file]) => next.has(file)));
    });
    setPreviewThumbnails((prev) => {
      if ([...prev.keys()].every((file) => next.has(file))) {
        return prev;
      }
      return new Map([...prev].filter(([file]) => next.has(file)));
    });
    const additions = [...next].filter((file) => !cache.has(file));
    setPreparationStatuses((prev) => {
      if (
        !additions.length &&
        [...prev.keys()].every((file) => next.has(file))
      ) {
        return prev;
      }
      const updated = new Map([...prev].filter(([file]) => next.has(file)));
      for (const file of additions) {
        updated.set(file, "queued");
      }
      return updated;
    });
    for (const file of additions) {
      // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: The queue entry owns file identity checks and completion cleanup.
      const task = pending.current.then(async () => {
        // Give the selected-file preview a paint before any optional preparation.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (cache !== jobs.current || !selected.current.has(file)) {
          cache.delete(file);
          return;
        }
        setPreparationStatuses((prev) => new Map(prev).set(file, "processing"));
        try {
          const result = await prepareMediaUpload(file, {
            compress,
            maxSizeMB,
            thumbnail: true,
          });
          if (cache === jobs.current && selected.current.has(file)) {
            const hash = result.metadata.image?.blurhash;
            const thumbnail = result.thumbnail;
            if (hash) {
              setPreviewBlurHashes((prev) => new Map(prev).set(file, hash));
            }
            if (thumbnail) {
              setPreviewThumbnails((prev) =>
                new Map(prev).set(file, thumbnail)
              );
            }
          }
          return result;
        } catch {
          // Preparation is optional; the original file stays available.
        } finally {
          if (cache === jobs.current && selected.current.has(file)) {
            setPreparationStatuses((prev) =>
              new Map(prev).set(file, "settled")
            );
          }
        }
      });
      cache.set(file, task);
      pending.current = task.then(() => undefined);
    }
    return () => {
      selected.current = new Set();
    };
  }, [items, compress, maxSizeMB]);
  const getPrepared = useCallback((file: File) => jobs.current.get(file), []);
  return {
    getPrepared,
    preparationStatuses,
    previewBlurHashes,
    previewThumbnails,
  };
}
