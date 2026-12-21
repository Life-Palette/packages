import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MediaComposer, uploadMediaDraft } from "../dist/index.js";

const photo = (name) => new File(["fixture"], name, { type: "image/jpeg" });

test("passes privacy by file identity in draft order, including both Live Photo files", async () => {
  const cover = photo("live.jpg");
  const sidecar = new File(["motion"], "live.mp4", { type: "video/mp4" });
  const publicFile = photo("public.jpg");
  const legacy = photo("legacy.jpg");
  const draft = {
    items: [
      { data: { file: publicFile, isPrivate: false }, id: "c", type: "new" },
      {
        data: { sec_uid: "existing-photo", type: "image/png" },
        id: "b",
        type: "existing",
      },
      {
        data: {
          file: cover,
          isPrivate: true,
          lat: 0,
          lng: 1,
          videoFile: sidecar,
        },
        id: "a",
        type: "new",
      },
      { data: { file: legacy }, id: "d", type: "new" },
    ],
    markers: {},
  };
  const result = await uploadMediaDraft(
    draft,
    async (files, locations, privacy) => {
      assert.deepEqual(files, [publicFile, cover, sidecar, legacy]);
      assert.deepEqual(
        [...privacy],
        [
          [publicFile, false],
          [cover, true],
          [sidecar, true],
        ]
      );
      assert.equal(privacy.has(legacy), false);
      assert.deepEqual([...locations], [[cover, { lat: 0, lng: 1 }]]);
      return ["public", "live", "clip", "legacy"].map((uid) => ({ uid }));
    }
  );
  assert.deepEqual(result.fileSecUids, [
    "public",
    "existing-photo",
    "live",
    "legacy",
  ]);
});

test("exposes opt-in accessible toggles on new files without enabling annotation UI", () => {
  const file = photo("new.jpg");
  const value = {
    items: [
      { data: { file }, id: "new", type: "new" },
      {
        data: {
          name: "existing",
          sec_uid: "exists",
          type: "image/jpeg",
          url: "blob:existing",
        },
        id: "old",
        type: "existing",
      },
    ],
    markers: { new: [{ id: "pin", label: "Existing annotation", x: 0, y: 1 }] },
  };
  const props = {
    onChange: () => undefined,
    preparationStatuses: new Map([[file, "settled"]]),
    value,
  };
  const render = (options) =>
    renderToStaticMarkup(
      createElement(MediaComposer, { ...props, ...options })
    );
  assert.doesNotMatch(render(), /data-thumbnail-visibility/);
  assert.match(render(), /标记图片/);
  const optedIn = render({ defaultIsPrivate: true, enableImageMarkers: false });
  assert.equal(
    (optedIn.match(/data-thumbnail-visibility="private"/g) ?? []).length,
    1
  );
  assert.match(
    optedIn,
    /aria-pressed="true"[^>]*data-thumbnail-visibility="private"/
  );
  assert.doesNotMatch(
    optedIn,
    /标记图片|data-thumbnail-marker-count|Existing annotation/
  );
  assert.match(
    render({ defaultIsPrivate: false }),
    /data-thumbnail-visibility="public"/
  );
});

test("only shows an uploaded badge and saved privacy for opted-in existing items", () => {
  const item = (id, isPrivate) => ({
    data: {
      isPrivate,
      name: `${id}.jpg`,
      sec_uid: id,
      type: "image/jpeg",
      url: `blob:${id}`,
    },
    id,
    type: "existing",
  });
  const value = {
    items: [item("known", false), item("unknown"), item("ineligible", true)],
    markers: {},
  };
  const render = (options) =>
    renderToStaticMarkup(
      createElement(MediaComposer, {
        onChange: () => undefined,
        value,
        ...options,
      })
    );
  assert.doesNotMatch(
    render({ defaultIsPrivate: true }),
    /data-thumbnail-visibility|data-thumbnail-existing/
  );
  const optedIn = render({
    canEditVisibility: (media) => media.id !== "ineligible",
    defaultIsPrivate: true,
    showExistingBadge: true,
  });
  assert.equal((optedIn.match(/data-thumbnail-existing/g) ?? []).length, 3);
  assert.equal(
    (optedIn.match(/data-thumbnail-visibility="public"/g) ?? []).length,
    1
  );
  assert.doesNotMatch(optedIn, /data-thumbnail-visibility="private"/);
  assert.match(optedIn, /aria-describedby="[^"]+" aria-label="known.jpg"/);
  assert.doesNotMatch(
    render({ canEditVisibility: () => true }),
    /data-thumbnail-visibility/
  );
});

test("single-photo editing omits all add, thumbnail, and reorder UI while retaining photo controls", () => {
  const item = (id) => ({
    data: {
      isPrivate: false,
      lat: 0,
      lng: 25,
      name: `${id}.jpg`,
      sec_uid: id,
      type: "image/jpeg",
      url: `blob:${id}`,
    },
    id,
    type: "existing",
  });
  const value = { items: [item("first"), item("extra")], markers: {} };
  const props = {
    canEditVisibility: () => true,
    defaultIsPrivate: true,
    onChange: () => undefined,
    renderLocationPicker: () => null,
    value,
  };
  const edit = renderToStaticMarkup(
    createElement(MediaComposer, { ...props, mode: "edit-single" })
  );
  assert.match(edit, /data-media-composer-mode="edit-single"/);
  assert.match(edit, /data-media-edit-controls/);
  assert.match(edit, /data-thumbnail-location="set"/);
  assert.match(edit, /data-thumbnail-visibility="public"/);
  assert.match(edit, /标记图片/);
  assert.equal((edit.match(/<eos-image/g) ?? []).length, 1);
  assert.doesNotMatch(
    edit,
    /extra\.jpg|type="file"|data-media-tile|文件操作|添加文件/
  );
  const upload = renderToStaticMarkup(createElement(MediaComposer, props));
  assert.match(upload, /type="file"/);
  assert.match(upload, /data-media-tile/);
  assert.match(upload, /文件操作/);
});
