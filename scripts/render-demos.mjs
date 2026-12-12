import { bundle } from "@remotion/bundler";
import { renderStill, renderMedia, selectComposition } from "@remotion/renderer";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { demos } from "../video/demos.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = fileURLToPath(new URL("../public/demos/", import.meta.url));
await mkdir(output, { recursive: true });
const serveUrl = await bundle({ entryPoint: root + "video/index.jsx", publicDir: root + "public" });
for (const { id } of demos) {
  const composition = await selectComposition({ serveUrl, id });
  await renderStill({composition, serveUrl, frame: 25, imageFormat:"jpeg", output: output + id + ".jpg"});
  await renderMedia({ composition, serveUrl, codec: "h264", muted: true, outputLocation: output + id + ".mp4", concurrency: 3 });
  console.log("Rendered " + id);
}
