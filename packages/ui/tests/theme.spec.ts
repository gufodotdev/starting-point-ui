import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";
import { fileURLToPath } from "url";
import { expect, test } from "./fixtures";

test("the styles build without Tailwind's own colors", async () => {
  const build = postcss([tailwindcss()]).process(
    `@import "tailwindcss" source(none);
    @theme { --color-*: initial; --color-black: #000; --color-white: #fff; }
    @import "../src/css/index.css";`,
    { from: fileURLToPath(new URL("theme.css", import.meta.url)) },
  );
  expect((await build).css).toContain("--radius");
});
