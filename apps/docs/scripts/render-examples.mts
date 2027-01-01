import { existsSync } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { format } from "prettier";
import { formatterFactory, HtmlValidate, type Result } from "html-validate";
const { PageContext } = await import("../examples/shared/lib/page");

const sources = path.resolve("examples");
const output = path.resolve("content/examples");

const lowercased = ["autoComplete", "maxLength", "inputMode", "srcSet", "fetchPriority"];

// Lucide marks its icons with classes, a fixed size and aria-hidden, which the
// components don't need.
function cleanIcon(svg: string): string {
  return svg
    .replace(/lucide[^\s"]*\s/g, "")
    .replace(/\sclass="lucide[^"\s]*"/, "")
    .replace(/\s(width="24"|height="24"|aria-hidden="true")/g, "");
}

// React writes no whitespace between tags, closes empty svg shapes with an end
// tag, escapes & and > inside class attributes (hiding variants like
// [&_a]:underline), renders apostrophes and no-break spaces as entities the
// other way round from hand-written html, and writes boolean attributes as
// name="".
function clean(html: string): string {
  return html
    .replace(/<(path|circle|rect|line|polyline|polygon|ellipse)\b([^>]*)><\/\1>/g, "<$1$2 />")
    .replace(/></g, ">\n<")
    .replace(/<([a-z0-9]+)\b([^>]*)>\n<\/\1>/g, "<$1$2></$1>")
    .replace(/<\/svg>(?=[^\s<])/g, "</svg>\n")
    .replace(/<link rel="preload"[^>]*\/>/g, "")
    .replace(/<svg\b[^>]*\sclass="lucide[^>]*>/g, cleanIcon)
    .replace(new RegExp(`\\s(${lowercased.join("|")})=`, "g"), (match) => match.toLowerCase())
    .replace(/\sclass="([^"]*)"/g, (_, value: string) => ` class="${value.replace(/&amp;/g, "&").replace(/&gt;/g, ">").replace(/&lt;/g, "<")}"`)
    .replace(/\s(?!value=|alt=)([a-z-]+)=""/g, " $1")
    .replace(/&#x27;/g, "'")
    .replace(/\u00a0/g, "&nbsp;");
}

// Text that does not fit on its line gets hugged by Prettier (>Sign in</a on
// one line, > on the next) when there is no whitespace around it, which is how
// React renders it. Padding those elements with line breaks and formatting
// again lays them out like hand-written html. Only elements that start their
// own line are padded: inside running text the padding would render as spaces.
// Labels keep their text hugged.
function pad(html: string, needle: string, replacement: string): string {
  for (let i = html.indexOf(needle); i !== -1; i = html.indexOf(needle, i + 1)) {
    const start = html.lastIndexOf("<", i);
    if (html[start - 1] === "\n") return html.slice(0, i) + replacement + html.slice(i + needle.length);
  }
  return html;
}

// Line breaks inside a <pre> show on the page, so its content is kept as is.
function keepPre(html: string) {
  const blocks: string[] = [];
  return {
    html: html.replace(/(<pre\b[^>]*>)([\s\S]*?)<\/pre>/g, (_, tag: string, content: string) => `${tag}pre-${blocks.push(content.replace(/&quot;/g, '"')) - 1}-pre</pre>`),
    restore: (formatted: string) => formatted.replace(/\s*pre-(\d+)-pre\s*/g, (_, i: string) => blocks[Number(i)]),
  };
}

async function prettify(html: string): Promise<string> {
  const first = await format(html, { parser: "html" });
  let padded = html;
  for (const [, text, tag] of first.matchAll(/\n\s*>([^<\n]+)<\/([a-z0-9]+)\n\s*>/g)) {
    if (tag === "label") continue;
    padded = pad(padded, `>${text}</${tag}>`, `>\n${text}\n</${tag}>`);
  }
  for (const [, text] of first.matchAll(/\n\s*>([^<\n]+)\n/g)) {
    padded = pad(padded, `>${text}`, `>\n${text}`);
  }
  return padded === html ? first : format(padded, { parser: "html" });
}

const validator = new HtmlValidate({
  extends: ["html-validate:recommended"],
  rules: {
    "void-style": ["error", { style: "selfclose" }],
    // The colors of highlighted code.
    "no-inline-style": ["error", { allowedProperties: ["--shiki-light", "--shiki-dark"] }],
  },
});

type Page = { default: ComponentType; title: string; styles?: string[]; style?: string };

const rendered: { target: string; html: string }[] = [];
const results: Result[] = [];

// A page that exports styles renders once per style, into a folder named
// after it. Pages in subfolders keep their folder.
for (const category of await readdir(sources, { withFileTypes: true })) {
  const pages = path.join(sources, category.name, "pages");
  if (!existsSync(pages)) continue;

  for (const file of await readdir(pages, { recursive: true })) {
    if (!file.endsWith(".tsx")) continue;
    const page: Page = await import(path.join(pages, file));
    const relative = file.split(path.sep).join("/").replace(/\.tsx$/, ".html");

    for (const style of page.styles ?? [page.style]) {
      const target = page.styles ? `${style}/${relative}` : relative;
      const dir = path.posix.dirname(target) === "." ? "" : path.posix.dirname(target);
      const markup = renderToStaticMarkup(createElement(PageContext, { value: { dir, style } }, createElement(page.default)));
      const pre = keepPre(markup);
      const html = pre.restore(await prettify(clean(pre.html)));
      const document = `<!DOCTYPE html><html lang="en"><head><title>${page.title}</title></head><body>${html}</body></html>`;
      const report = await validator.validateString(document, `${category.name}/${target}`);
      results.push(...report.results);
      rendered.push({ target: path.join(output, category.name, target), html });
    }
  }
}

if (results.length > 0) {
  console.error(formatterFactory("stylish")(results));
  process.exit(1);
}

for (const category of new Set(rendered.map(({ target }) => path.relative(output, target).split(path.sep)[0]))) {
  await rm(path.join(output, category), { recursive: true, force: true });
}

for (const { target, html } of rendered) {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html);
}

console.log(`rendered ${rendered.length} example pages`);
