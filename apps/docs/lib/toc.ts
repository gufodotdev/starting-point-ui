import GithubSlugger from "github-slugger";

export type TocItem = { title: string; id: string; items: TocItem[] };

function plain(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]/g, "")
    .trim();
}

export function getToc(content: string): TocItem[] {
  const slugger = new GithubSlugger();
  const toc: TocItem[] = [];
  let fence = false;

  for (const line of content.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (fence) continue;
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const title = plain(match[2]);
    const id = slugger.slug(title);
    const level = match[1].length;
    if (level === 2) toc.push({ title, id, items: [] });
    else if (level === 3) (toc.at(-1)?.items ?? toc).push({ title, id, items: [] });
  }

  return toc;
}
