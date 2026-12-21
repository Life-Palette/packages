import assert from "node:assert/strict";
import { test } from "node:test";
import { createImageThumbnail } from "../src/components/media-composer/create-image-thumbnail.ts";

function mockBrowser(t, createImageBitmap, canvas) {
  const values = {
    createImageBitmap,
    document: { createElement: () => canvas },
  };
  for (const [name, value] of Object.entries(values)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (descriptor) {
        Object.defineProperty(globalThis, name, descriptor);
      } else {
        delete globalThis[name];
      }
    });
  }
}

test("reuses small photos and generates bounded thumbnails from prepared bytes", async (t) => {
  const photo = new File(["prepared"], "photo.png", { type: "image/png" });
  const result = new Blob(["thumbnail"], { type: "image/webp" });
  let decodeCount = 0;
  let closed = false;
  const canvas = {
    getContext: () => ({ drawImage: () => undefined }),
    toBlob: (callback) => callback(result),
  };
  mockBrowser(
    t,
    async (source, options) => {
      decodeCount++;
      assert.equal(source, photo);
      assert.deepEqual([options.resizeWidth, options.resizeHeight], [384, 192]);
      return {
        close: () => {
          closed = true;
        },
        height: options.resizeHeight,
        width: options.resizeWidth,
      };
    },
    canvas
  );

  assert.equal(await createImageThumbnail(photo, 120, 80), photo);
  assert.equal(decodeCount, 0);
  assert.equal(await createImageThumbnail(photo, 1200, 600), result);
  assert.deepEqual([canvas.width, canvas.height], [384, 192]);
  assert.equal(closed, true);
});

test("caps elongated output and releases the bitmap on encoder failure", async (t) => {
  const photo = new File(["prepared"], "wide.png", { type: "image/png" });
  let closed = false;
  mockBrowser(
    t,
    async (_, options) => {
      assert.equal(options.resizeWidth, 512);
      assert.equal(options.resizeHeight, 13);
      return {
        close: () => {
          closed = true;
        },
        height: options.resizeHeight,
        width: options.resizeWidth,
      };
    },
    {
      getContext: () => ({ drawImage: () => undefined }),
      toBlob: () => {
        throw new Error("encoder unavailable");
      },
    }
  );

  assert.equal(await createImageThumbnail(photo, 4000, 100), undefined);
  assert.equal(closed, true);
});
