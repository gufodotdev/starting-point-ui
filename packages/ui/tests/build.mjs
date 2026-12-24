// Bundles the JS for the test harness. Tests inject their own markup and assert
// behavior (events, attributes, DOM state) on a page without CSS. The few about
// looks load styled.html, with the classes that the specs use. Kept in memory, so
// test runs at the same time don't share files.

import tailwindcss from "@tailwindcss/postcss";
import * as esbuild from "esbuild";
import postcss from "postcss";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const dir = dirname(fileURLToPath(import.meta.url));

const { outputFiles } = await esbuild.build({
  entryPoints: [join(dir, "../src/js/index.ts")],
  bundle: true,
  write: false,
  format: "esm",
  logLevel: "warning",
});

const { css } = await postcss([tailwindcss()]).process(
  `@import "tailwindcss" source(none);
  @source "./*.spec.ts";
  @import "../src/css/index.css";`,
  { from: join(dir, "styled.css") },
);

export const files = {
  "/index.js": outputFiles[0].text,
  // Blank page that loads the bundle. Tests inject markup into the body; the
  // observer auto-initializes it.
  "/index.html": `<!doctype html><meta charset="utf-8"><script type="module" src="/index.js"></script>`,
  "/styled.html": `<!doctype html><meta charset="utf-8"><style>${css}</style><script type="module" src="/index.js"></script>`,
  // Build tools targeting browsers without :dir() rewrite it to :lang().
  "/lowered.html": `<!doctype html><meta charset="utf-8"><style>${css
    .replaceAll(":dir(rtl)", ":lang(ar)")
    .replaceAll(":dir(ltr)", ":not(:lang(ar))")}</style><script type="module" src="/index.js"></script>`,
};
