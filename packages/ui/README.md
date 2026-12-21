# @life-palette/ui

React 19 components and styles for Life Palette apps. Build with
`pnpm --filter @life-palette/ui build`. Install React, React DOM, and
`@eosjs/ui` alongside the package. Requires EOS Scene and image load dimensions.

In the app's Tailwind 4 stylesheet, add `@import "@life-palette/ui/tailwind.css";`
with the other imports. Define the same semantic theme tokens as LifePalette Web
(background/foreground, card, border, input, primary, secondary, muted,
accent, popover, destructive, ring) and a class-based dark variant.

```tsx
const [draft, setDraft] = useState<MediaDraft>({ items: [], markers: {} });
<MediaComposer value={draft} onChange={setDraft} mapBaseUrl="https://map.lpalette.cn" />;
```

By default all file types can be selected. To limit them, pass an `accept` string
and an optional matching `addLabel`. Ordinary files display an icon, name and
compact type badge without reading file contents. A `mapBaseUrl` enables the
built-in location dialog; `renderLocationPicker` overrides it. The map host
must allow the consuming app's origin.

`uploadMediaDraft(draft, upload)` prepares the ordered batch and returns
persistent file IDs and image markers keyed by those IDs. Pass an authenticated
batch uploader (for example the LifePalette upload adapter); the component never
writes to the network when files are selected. The host still submits the topic.
Pass `defaultIsPrivate={true}` or `defaultIsPrivate={false}` to show a privacy
toggle on each new attachment and set its starting visibility. Leaving this prop
out hides those controls. Pass `enableImageMarkers={false}` in hosts that do not
store topic annotations. A batch uploader may read its third callback argument,
a readonly map of files to explicitly selected privacy booleans. A Live Photo's
cover and clip always share the chosen value.
Hosts editing existing media can also pass a `canEditVisibility` predicate
and the stored boolean as `item.data.isPrivate`. Existing items do not show
privacy controls unless explicitly enabled. Set `showExistingBadge` to distinguish
already uploaded items from local picks.


Use `mode="edit-single"` when editing one previously uploaded photo. The
component renders the first draft item without upload, drag-drop, removable
thumbnails, or sorting controls. Location, visibility and image annotations
remain editable under their regular options; the host saves the draft.


Photo compression and BlurHash use the existing uploader SDK. When the host needs to reuse the prepared file during upload, call `usePrepareMediaImages` and pass its statuses, hashes, and thumbnail blobs to the composer; this keeps a single queue.
The thumbnail is generated once from the prepared image. Its object URL is
owned by the tile and revoked when the tile changes or is removed. If the
browser cannot generate it, the tile falls back to the original after preparation.
Optional `prepareFiles`, `readLocation`, `preparationStatuses` and
`previewBlurHashes` and `previewThumbnails` adapt pairing and background media preparation.
