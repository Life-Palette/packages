import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { acceptsFile, MediaComposer, uploadMediaDraft } from "../dist/index.js";

test("keeps matched MIME and extension rules consistent", () => {
  const unknown = new File(["fixture"], "fixture.PDF");
  assert.equal(acceptsFile(unknown), true);
  assert.equal(acceptsFile(unknown, "image/*"), false);
  assert.equal(acceptsFile(unknown, "image/*,.pdf"), true);
});

test("keeps draft order and binds markers to uploaded image IDs", async () => {
  const photo = new File(["image"], "photo.jpg", { type: "image/jpeg" });
  const motion = new File(["video"], "photo.mp4", { type: "video/mp4" });
  const other = new File(["image"], "second.jpg", { type: "image/jpeg" });
  const point = { id: "pin", label: " spot ", x: 0, y: 1 };
  const draft = {
    items: [
      {
        data: { file: photo, lat: 0, lng: 0, videoFile: motion },
        id: "a",
        type: "new",
      },
      {
        data: { sec_uid: "existing-photo", type: "image/png" },
        id: "b",
        type: "existing",
      },
      { data: { file: other }, id: "c", type: "new" },
    ],
    markers: { a: [point], b: [point], c: [point] },
  };
  const result = await uploadMediaDraft(draft, async (files, locations) => {
    assert.deepEqual(files, [photo, motion, other]);
    assert.deepEqual(locations.get(photo), { lat: 0, lng: 0 });
    return ["uploaded-photo", "motion", "second-photo"].map((uid) => ({ uid }));
  });
  assert.deepEqual(result.fileSecUids, [
    "uploaded-photo",
    "existing-photo",
    "second-photo",
  ]);
  assert.deepEqual(Object.keys(result.imageMarkers), result.fileSecUids);
  assert.equal(result.imageMarkers["second-photo"][0].label, "spot");
});

test("fails rather than building a topic with an incomplete upload", async () => {
  const file = new File([], "photo.jpg", { type: "image/jpeg" });
  await assert.rejects(
    uploadMediaDraft(
      { items: [{ data: { file }, id: "a", type: "new" }], markers: {} },
      async () => []
    )
  );
});

test("empty upload area keeps a standalone width class", () => {
  const html = renderToStaticMarkup(
    createElement(MediaComposer, {
      onChange: () => undefined,
      value: { items: [], markers: {} },
    })
  );
  const [beforeEmptyButton] = html.split("data-empty-media-preview");
  const button = beforeEmptyButton.split("<button").at(-1);
  assert.notEqual(beforeEmptyButton, html);
  assert.ok(
    button?.includes(" w-full "),
    "empty upload button must fill its column"
  );
});

test("thumbnails and the add button use a wrapping strip by default", () => {
  const html = renderToStaticMarkup(
    createElement(MediaComposer, {
      onChange: () => undefined,
      value: {
        items: [
          {
            data: {
              name: "motion.mp4",
              sec_uid: "motion",
              type: "video/mp4",
              url: "https://example.test/motion.mp4",
            },
            id: "photo",
            type: "existing",
          },
        ],
        markers: {},
      },
    })
  );
  assert.match(html, /class="flex flex-wrap gap-2 p-1"/);
  assert.doesNotMatch(html, /overflow-x-auto/);
  assert.match(html, /text-foreground grid size-4 place-items-center/);
});
