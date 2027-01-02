import fs from "fs";
import path from "path";
import { createHighlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { codeThemeDark, codeThemeLight } from "@/lib/code-theme";

const directory = path.join(process.cwd(), "content", "examples");
const segment = /^[a-z0-9-]+$/;

const highlighter = createHighlighter({
  themes: [codeThemeLight, codeThemeDark],
  langs: ["html"],
  engine: createJavaScriptRegexEngine(),
});

export function readExampleFile(category: string, style: string, page: string): string | null {
  if (![category, style, page].every((part) => segment.test(part))) return null;
  const file = path.join(directory, category, style, `${page}.html`);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : null;
}

export function getExampleFiles() {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).flatMap((category) =>
    fs.readdirSync(path.join(directory, category)).flatMap((style) =>
      fs
        .readdirSync(path.join(directory, category, style))
        .filter((file) => file.endsWith(".html"))
        .map((file) => ({ category, style, page: file.slice(0, -5) })),
    ),
  );
}

export function expandExamples(content: string): string {
  return content.replace(/<Example heading="([^"]+)" category="([a-z0-9-]+)" style="([a-z0-9-]+)" page="([a-z0-9-]+)"[^>]*\/>/g, (tag, heading, category, style, page) => {
    const code = readExampleFile(category, style, page);
    return code === null ? tag : `## ${heading}\n\n\`\`\`html\n${code.trim()}\n\`\`\``;
  });
}

export async function highlightExample(code: string): Promise<string> {
  const html = (await highlighter).codeToHtml(code, {
    lang: "html",
    themes: { light: codeThemeLight, dark: codeThemeDark },
    defaultColor: false,
  });
  return html.replace(/^[\s\S]*?<code>|<\/code><\/pre>$/g, "");
}
